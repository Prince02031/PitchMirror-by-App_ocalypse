import { z } from "zod";
import { generateStructured, type PlanStage } from "./openrouter.js";

const TopicQuestion = z.object({
  topic: z.string().min(2).max(40),
  prompt: z.string().min(10).max(220),
});

const CueCard = z.object({
  topic: z.string().min(2).max(50),
  prompt: z.string().min(20).max(400),
  bullets: z.array(z.string().min(3).max(120)).min(3).max(5),
});

const PlanSchema = z.object({
  part1: z.array(TopicQuestion).length(4),
  part2: CueCard,
  part3: z.array(TopicQuestion).length(3),
});

export interface IeltsPlan {
  stages: PlanStage[];
  model: string;
  context: string;
  band: string;
}

const SYSTEM_PROMPT = `You write IELTS Speaking test content for a practice app.
Rules:
- Part 1: exactly 4 short everyday questions on 4 different familiar topics.
- Part 2: one cue card starting "Describe ..." plus exactly 4 short bullet points a candidate must cover.
- Part 3: exactly 3 abstract discussion questions linked to the Part 2 topic.
- Examiner English, natural and neutral. Match the target band from 5 to 9 in half-band steps: lower bands need simpler, concrete questions; higher bands need more abstract, evaluative prompts.
- No personal data requests. No yes/no questions. No multi-part Part 1 questions.
- Return JSON only, matching:
{"part1":[{"topic":"Hometown","prompt":"..."}],"part2":{"topic":"...","prompt":"Describe ...","bullets":["what it is","when ...","why ...","how you feel"]},"part3":[{"topic":"Society","prompt":"..."}]}
- No markdown, no code fences, no commentary.`;

export async function generateIeltsPlan(context: string, band: string): Promise<IeltsPlan> {
  const { data, model } = await generateStructured(
    SYSTEM_PROMPT,
    `Target band: ${band}\nCandidate topics/context: ${context}`,
    PlanSchema,
    900,
  );

  const cueCard = `${data.part2.prompt} ${data.part2.bullets
    .map((bullet, index) => `${index === 0 ? "Say" : "and"} ${bullet}`)
    .join(", ")}.`;

  const stages: PlanStage[] = [
    ...data.part1.map((question, index) => ({
      id: `ai-p1-${index}`,
      kind: "response" as const,
      title: `Part 1 · ${question.topic}`,
      part: "Part 1",
      prompt: question.prompt,
      durationSec: 25,
    })),
    {
      id: "ai-p2-prep",
      kind: "prep" as const,
      title: "Part 2 · Preparation",
      part: "Part 2",
      prompt: cueCard,
      detail: "Make notes. You have one minute. Then speak for up to two minutes.",
      durationSec: 60,
      notes: true,
      competency: "Cue card",
    },
    {
      id: "ai-p2",
      kind: "response" as const,
      title: `Part 2 · ${data.part2.topic}`,
      part: "Part 2",
      prompt: cueCard,
      detail: `Keep going. Cover all ${data.part2.bullets.length} bullets. Aim for the full two minutes.`,
      durationSec: 120,
      competency: "Cue card",
    },
    ...data.part3.map((question, index) => ({
      id: `ai-p3-${index}`,
      kind: "response" as const,
      title: `Part 3 · ${question.topic}`,
      part: "Part 3",
      prompt: question.prompt,
      durationSec: 45,
    })),
  ];

  return { stages, model, context, band };
}
