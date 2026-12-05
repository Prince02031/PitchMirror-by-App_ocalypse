import { createReadStream, existsSync, mkdirSync, statSync, unlinkSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { Router } from "express";
import multer from "multer";
import { withUser, type AuthedRequest } from "../auth.js";
import { config } from "../config.js";
import { db, type ReportRow } from "../db/index.js";
import { mentorCanViewReport } from "../orgAccess.js";

export const videoRouter = Router();

mkdirSync(config.videoDir, { recursive: true });

function videoPath(storageKey: string): string {
  return resolve(config.videoDir, storageKey);
}

function removeFile(storageKey: string): void {
  try {
    const path = videoPath(storageKey);
    if (existsSync(path)) unlinkSync(path);
  } catch {
    /* already gone */
  }
}

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    mkdirSync(config.videoDir, { recursive: true });
    callback(null, config.videoDir);
  },
  filename: (_req, file, callback) => {
    const extension = file.mimetype.includes("mp4") ? ".mp4" : ".webm";
    callback(null, `${randomUUID()}${extension}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 150 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    if (file.mimetype === "video/webm" || file.mimetype === "video/mp4") {
      callback(null, true);
      return;
    }
    callback(new Error("Only WebM or MP4 video is accepted."));
  },
});

function findReport(reportId: string, userId: number): ReportRow | undefined {
  const row = db.prepare("SELECT * FROM reports WHERE id = ?").get(reportId) as
    | ReportRow
    | undefined;
  return row && row.user_id === userId ? row : undefined;
}

function findAccessibleReport(
  reportId: string,
  userId: number,
): { row: ReportRow; owner: boolean } | undefined {
  const row = db.prepare("SELECT * FROM reports WHERE id = ?").get(reportId) as
    | ReportRow
    | undefined;
  if (!row) return undefined;
  const owner = row.user_id === userId;
  if (!owner && !mentorCanViewReport(userId, reportId)) return undefined;
  return { row, owner };
}

export function deleteVideoForReport(reportId: string): void {
  const row = db
    .prepare("SELECT storage_key FROM video_assets WHERE report_id = ?")
    .get(reportId) as { storage_key: string } | undefined;
  if (row) {
    removeFile(row.storage_key);
    db.prepare("DELETE FROM video_assets WHERE report_id = ?").run(reportId);
  }
}

export function cleanupExpiredVideos(): number {
  const rows = db
    .prepare(
      `SELECT report_id, storage_key FROM video_assets
       WHERE uploaded_at < datetime('now', ?)`,
    )
    .all(`-${config.videoRetentionDays} days`) as Array<{
    report_id: string;
    storage_key: string;
  }>;
  for (const row of rows) {
    removeFile(row.storage_key);
    db.prepare("DELETE FROM video_assets WHERE report_id = ?").run(row.report_id);
  }
  return rows.length;
}

export function startVideoRetention(): void {
  const run = () => {
    try {
      cleanupExpiredVideos();
    } catch {
      // A locked or missing file must not stop the server.
    }
  };
  run();
  const timer = setInterval(run, 24 * 60 * 60 * 1000);
  timer.unref();
}

videoRouter.post(
  "/reports/:id/video",
  withUser,
  upload.single("video"),
  (req, res) => {
    const user = (req as AuthedRequest).user;
    const report = findReport(String(req.params.id), user.id);
    const file = (req as AuthedRequest & { file?: Express.Multer.File }).file;
    if (!report) {
      if (file) removeFile(file.filename);
      res.status(404).json({ statusCode: "E1315", statusDetail: "Report not found." });
      return;
    }
    if (!file) {
      res.status(400).json({ statusCode: "E1312", statusDetail: "video file is required." });
      return;
    }

    const previous = db
      .prepare("SELECT storage_key FROM video_assets WHERE report_id = ?")
      .get(report.id) as { storage_key: string } | undefined;
    const duration = Number(req.body?.durationSec);
    db.prepare(
      `INSERT INTO video_assets (report_id, storage_key, mime_type, bytes, duration_sec, uploaded_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, datetime('now'), NULL)
       ON CONFLICT(report_id) DO UPDATE SET
         storage_key = excluded.storage_key,
         mime_type = excluded.mime_type,
         bytes = excluded.bytes,
         duration_sec = excluded.duration_sec,
         uploaded_at = datetime('now'),
         deleted_at = NULL`,
    ).run(
      report.id,
      file.filename,
      file.mimetype,
      file.size,
      Number.isFinite(duration) && duration > 0 ? Math.round(duration) : null,
    );
    if (previous && previous.storage_key !== file.filename) {
      removeFile(previous.storage_key);
    }

    res.json({
      statusCode: "S1000",
      statusDetail: "Video stored.",
      video: {
        reportId: report.id,
        mimeType: file.mimetype,
        bytes: file.size,
        url: `/api/reports/${report.id}/video`,
      },
    });
  },
);

videoRouter.get("/reports/:id/video", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const access = findAccessibleReport(String(req.params.id), user.id);
  if (!access) {
    res.status(404).json({ statusCode: "E1315", statusDetail: "Report not found." });
    return;
  }
  const report = access.row;
  const asset = db
    .prepare("SELECT * FROM video_assets WHERE report_id = ? AND deleted_at IS NULL")
    .get(report.id) as
    | { storage_key: string; mime_type: string; bytes: number }
    | undefined;
  if (!asset) {
    res.status(404).json({ statusCode: "E1315", statusDetail: "Video not found." });
    return;
  }
  const path = videoPath(asset.storage_key);
  if (!existsSync(path)) {
    res.status(404).json({ statusCode: "E1315", statusDetail: "Video file missing." });
    return;
  }

  const size = statSync(path).size;
  if (!access.owner) {
    const recent = db
      .prepare(
        `SELECT 1 FROM mentor_views
         WHERE mentor_user_id = ? AND report_id = ?
           AND viewed_at > datetime('now', '-30 minutes')`,
      )
      .get(user.id, report.id);
    if (!recent) {
      db.prepare("INSERT INTO mentor_views (mentor_user_id, report_id) VALUES (?, ?)").run(
        user.id,
        report.id,
      );
    }
  }
  const range = req.headers.range;
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Content-Type", asset.mime_type);
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (!range) {
    res.setHeader("Content-Length", size);
    createReadStream(path).pipe(res);
    return;
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  const start = match?.[1] ? Number(match[1]) : 0;
  const end = match?.[2] ? Number(match[2]) : size - 1;
  if (
    !match ||
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    end >= size ||
    start > end
  ) {
    res.status(416).setHeader("Content-Range", `bytes */${size}`).end();
    return;
  }
  res.status(206);
  res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
  res.setHeader("Content-Length", end - start + 1);
  createReadStream(path, { start, end }).pipe(res);
});

videoRouter.delete("/reports/:id/video", withUser, (req, res) => {
  const user = (req as AuthedRequest).user;
  const report = findReport(String(req.params.id), user.id);
  if (!report) {
    res.status(404).json({ statusCode: "E1315", statusDetail: "Report not found." });
    return;
  }
  deleteVideoForReport(report.id);
  res.json({ statusCode: "S1000", statusDetail: "Video deleted." });
});
