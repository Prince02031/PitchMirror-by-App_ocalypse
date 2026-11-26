import { config, requireEndpoint, type ServiceName } from "../config.js";

export type ErrorClass = "pending" | "configuration" | "client" | "user-state" | "transient";

export const TRANSIENT = new Set(["E1318", "E1319", "E1341", "E1601", "E1602", "E1603"]);
export const CONFIGURATION = new Set([
  "E1301",
  "E1303",
  "E1309",
  "E1311",
  "E1313",
  "E1315",
  "E1328",
  "E1331",
]);
export const USER_STATE = new Set(["E1317", "E1326", "E1342", "E1343"]);
export const PENDING = new Set(["P1003"]);
export const BROADCAST_CONFIRMATION = "I_HAVE_VERIFIED_THIS_GOES_TO_ALL_SUBSCRIBERS";

export function classifyCode(code: string): ErrorClass {
  if (PENDING.has(code)) return "pending";
  if (CONFIGURATION.has(code)) return "configuration";
  if (USER_STATE.has(code)) return "user-state";
  if (TRANSIENT.has(code)) return "transient";
  return "client";
}

export class ApplinkError extends Error {
  statusCode: string;
  statusDetail: string;
  service: string;
  raw: unknown;

  constructor(statusCode: string, statusDetail: string, service: string, raw: unknown) {
    super(`${service}: ${statusCode} — ${statusDetail}`);
    this.statusCode = statusCode;
    this.statusDetail = statusDetail;
    this.service = service;
    this.raw = raw;
  }

  get retryable(): boolean {
    return TRANSIENT.has(this.statusCode);
  }

  get isConfiguration(): boolean {
    return CONFIGURATION.has(this.statusCode);
  }

  get isPending(): boolean {
    return PENDING.has(this.statusCode);
  }
}

/** Single place where tel: is produced. Masks stay opaque. */
export function toTelAddress(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error("Empty subscriber address.");
  if (trimmed === "tel:all") return trimmed;
  if (trimmed.startsWith("tel:")) {
    const rest = trimmed.slice(4).trim();
    if (!rest) throw new Error("Empty tel: address.");
    if (!/^[+\d\s-]+$/.test(rest)) return `tel:${rest}`;
    const digits = rest.replace(/[^\d]/g, "").replace(/^00/, "");
    return `tel:${digits.startsWith("0") ? `880${digits.slice(1)}` : digits}`;
  }
  const digits = trimmed.replace(/[^\d]/g, "").replace(/^00/, "");
  if (!digits) throw new Error(`Invalid subscriber address: ${raw}`);
  const msisdn = digits.startsWith("880")
    ? digits
    : digits.startsWith("0")
      ? `880${digits.slice(1)}`
      : `880${digits}`;
  return `tel:${msisdn}`;
}

export function maskAddress(address: string): string {
  const rest = address.replace(/^tel:/, "");
  if (rest.length <= 6) return "tel:***";
  return `tel:${rest.slice(0, 3)}****${rest.slice(-3)}`;
}

export function formatAmount(amount: string | number): string {
  const text = typeof amount === "number" ? amount.toFixed(2) : amount.trim();
  const match = text.match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match || /^0+(\.0+)?$/.test(text)) {
    throw new Error(`Invalid charge amount "${amount}" — must be a positive decimal string.`);
  }
  return `${match[1]}.${(match[2] ?? "").padEnd(2, "0")}`;
}

export function hasSubscriptionStatus(value: unknown, expected: "REGISTERED" | "UNREGISTERED" | "TRIAL"): boolean {
  return typeof value === "string" && value.toUpperCase().startsWith(expected);
}

interface ApplinkResponse {
  statusCode?: string;
  statusDetail?: string;
  [key: string]: unknown;
}

async function post(
  service: ServiceName,
  body: Record<string, unknown>,
  acceptedCodes: string[] = [],
): Promise<ApplinkResponse> {
  const url = requireEndpoint(service);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json;charset=utf-8" },
      body: JSON.stringify({
        applicationId: config.applicationId,
        password: config.password,
        ...body,
      }),
      signal: controller.signal,
    });
    const data = (await res.json()) as ApplinkResponse;
    const code = data.statusCode ?? "";
    if (code === "S1000" || acceptedCodes.includes(code)) return data;
    throw new ApplinkError(code, data.statusDetail ?? "Unknown error", service, data);
  } finally {
    clearTimeout(timer);
  }
}

export const applink = {
  requestOtp(subscriberId: string, applicationMetaData?: Record<string, string>) {
    return post("otpRequest", {
      subscriberId: toTelAddress(subscriberId),
      ...(applicationMetaData && Object.keys(applicationMetaData).length > 0
        ? { applicationMetaData }
        : {}),
    });
  },
  verifyOtp(referenceNo: string, otp: string) {
    return post("otpVerify", { referenceNo: String(referenceNo), otp: String(otp) });
  },
  sendSms(destinationAddresses: string[], message: string, deliveryStatusRequest: "0" | "1" = "1") {
    if (!Array.isArray(destinationAddresses) || destinationAddresses.length === 0) {
      throw new Error("destinationAddresses must be a non-empty array.");
    }
    if (destinationAddresses.includes("tel:all")) {
      throw new Error("Use broadcastSms() with explicit confirmation for tel:all.");
    }
    return post("smsSend", {
      version: "1.0",
      destinationAddresses: destinationAddresses.map(toTelAddress),
      message: String(message),
      deliveryStatusRequest,
    });
  },
  broadcastSms(message: string, confirmation: string) {
    if (confirmation !== BROADCAST_CONFIRMATION) {
      throw new Error("Broadcast refused: confirmation constant did not match.");
    }
    return post("smsSend", {
      version: "1.0",
      destinationAddresses: ["tel:all"],
      message: String(message),
      deliveryStatusRequest: "0",
    });
  },
  register(subscriberId: string) {
    return post("subscriptionSend", { subscriberId: toTelAddress(subscriberId), action: "1" });
  },
  unregister(subscriberId: string) {
    return post("subscriptionSend", { subscriberId: toTelAddress(subscriberId), action: "0" });
  },
  chargingInfo(subscriberIds: string[]) {
    if (!Array.isArray(subscriberIds) || subscriberIds.length === 0 || subscriberIds.length > 10) {
      throw new Error("subscriberIds must be an array of 1 to 10 addresses.");
    }
    return post("subscriptionChargingInfo", {
      subscriberIds: subscriberIds.map(toTelAddress),
    });
  },
  async queryBase() {
    const data = await post("subscriptionQueryBase", {});
    const size = Number.parseInt(String(data.baseSize ?? "0"), 10);
    return { ...data, size: Number.isFinite(size) ? size : 0 };
  },
  startCharge(input: {
    externalTrxId: string;
    amount: string | number;
    subscriberId: string;
  }) {
    if (!input.externalTrxId?.trim()) {
      throw new Error("externalTrxId is required and must be persisted before calling startCharge.");
    }
    return post(
      "caasDebit",
      {
        externalTrxId: String(input.externalTrxId),
        amount: formatAmount(input.amount),
        paymentInstrumentName: "Mobile Account",
        subscriberId: toTelAddress(input.subscriberId),
        Currency: "BDT",
      },
      ["P1003"],
    );
  },
  confirmCharge(referenceNo: string, otp: string, sourceAddress: string) {
    return post("caasOtpVerify", {
      referenceNo: String(referenceNo),
      otp: String(otp),
      sourceAddress: toTelAddress(sourceAddress),
    });
  },
  sendUssd(input: {
    sessionId: string;
    destinationAddress: string;
    message: string;
    ussdOperation: "mt-init" | "mt-cont" | "mt-fin";
  }) {
    return post("ussdSend", {
      version: "1.0",
      sessionId: String(input.sessionId),
      destinationAddress: toTelAddress(input.destinationAddress),
      message: String(input.message).replace(/[^\x20-\x7E\n]/g, "").slice(0, 160),
      ussdOperation: input.ussdOperation,
      encoding: "440",
    });
  },
  queryBalance(subscriberId: string) {
    return post("caasBalance", {
      subscriberId: toTelAddress(subscriberId),
      paymentInstrumentName: "MobileAccount",
      currency: "BDT",
    });
  },
};
