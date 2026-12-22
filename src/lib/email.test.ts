import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const sendMock = vi.fn();
vi.mock("resend", () => ({
  Resend: vi.fn().mockImplementation(function MockResend() {
    return { emails: { send: sendMock } };
  }),
}));

const sendMailMock = vi.fn();
const createTransportMock = vi.fn((options: unknown) => { void options; return { sendMail: sendMailMock }; });
vi.mock("nodemailer", () => ({ default: { createTransport: (options: unknown) => createTransportMock(options) } }));

const SMTP_VARS = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD"];

describe("sendEmail", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.resetModules();
    sendMock.mockReset();
    sendMailMock.mockReset();
    createTransportMock.mockClear();
    for (const key of SMTP_VARS) delete process.env[key];
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("no-ops without throwing when RESEND_API_KEY isn't configured", async () => {
    delete process.env.RESEND_API_KEY;
    process.env.EMAIL_FROM = "Ratnavue <no-reply@example.com>";
    const { sendEmail } = await import("@/lib/email");

    const result = await sendEmail({ to: "customer@example.com", subject: "Hi", html: "<p>Hi</p>", text: "Hi" });

    expect(result).toEqual({ ok: false, error: expect.stringMatching(/configured/i) });
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("no-ops without throwing when EMAIL_FROM isn't configured", async () => {
    process.env.RESEND_API_KEY = "re_test_key";
    delete process.env.EMAIL_FROM;
    const { sendEmail } = await import("@/lib/email");

    const result = await sendEmail({ to: "customer@example.com", subject: "Hi", html: "<p>Hi</p>", text: "Hi" });

    expect(result.ok).toBe(false);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it("sends through Resend and reports success when both are configured", async () => {
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.EMAIL_FROM = "Ratnavue <no-reply@example.com>";
    sendMock.mockResolvedValue({ data: { id: "email_123" }, error: null });
    const { sendEmail } = await import("@/lib/email");

    const result = await sendEmail({ to: "customer@example.com", subject: "Hi", html: "<p>Hi</p>", text: "Hi" });

    expect(result).toEqual({ ok: true });
    expect(sendMock).toHaveBeenCalledWith({
      from: "Ratnavue <no-reply@example.com>",
      to: "customer@example.com",
      subject: "Hi",
      html: "<p>Hi</p>",
      text: "Hi",
    });
  });

  it("forwards replyTo through to Resend when given", async () => {
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.EMAIL_FROM = "Ratnavue <no-reply@example.com>";
    sendMock.mockResolvedValue({ data: { id: "email_123" }, error: null });
    const { sendEmail } = await import("@/lib/email");

    await sendEmail({ to: "customer@example.com", subject: "Hi", html: "<p>Hi</p>", text: "Hi", replyTo: "support@ratnavue.com" });

    expect(sendMock).toHaveBeenCalledWith(expect.objectContaining({ replyTo: "support@ratnavue.com" }));
  });

  it("reports failure when Resend's API itself returns an error", async () => {
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.EMAIL_FROM = "Ratnavue <no-reply@example.com>";
    sendMock.mockResolvedValue({ data: null, error: { message: "Domain not verified" } });
    const { sendEmail } = await import("@/lib/email");

    const result = await sendEmail({ to: "customer@example.com", subject: "Hi", html: "<p>Hi</p>", text: "Hi" });

    expect(result).toEqual({ ok: false, error: "Domain not verified" });
  });

  it("catches a thrown exception (e.g. a network failure) rather than propagating it", async () => {
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.EMAIL_FROM = "Ratnavue <no-reply@example.com>";
    sendMock.mockRejectedValue(new Error("fetch failed"));
    const { sendEmail } = await import("@/lib/email");

    const result = await sendEmail({ to: "customer@example.com", subject: "Hi", html: "<p>Hi</p>", text: "Hi" });

    expect(result).toEqual({ ok: false, error: "fetch failed" });
  });

  describe("over SMTP (Spacemail)", () => {
    const message = { to: "customer@example.com", subject: "Hi", html: "<p>Hi</p>", text: "Hi", replyTo: "support@ratnavue.com" };

    it("defaults to Spacemail's server on 465 with SSL, and is used ahead of Resend", async () => {
      process.env.SMTP_USER = "no-reply@ratnavue.com";
      process.env.SMTP_PASSWORD = "secret";
      process.env.RESEND_API_KEY = "re_test_key";
      process.env.EMAIL_FROM = "Ratnavue <no-reply@ratnavue.com>";
      sendMailMock.mockResolvedValue({ messageId: "1" });
      const { sendEmail, emailProvider } = await import("@/lib/email");

      expect(emailProvider()).toBe("smtp");
      expect(await sendEmail(message)).toEqual({ ok: true });
      expect(createTransportMock).toHaveBeenCalledWith(
        expect.objectContaining({ host: "mail.spacemail.com", port: 465, secure: true, auth: { user: "no-reply@ratnavue.com", pass: "secret" } }),
      );
      expect(sendMailMock).toHaveBeenCalledWith({ from: "Ratnavue <no-reply@ratnavue.com>", ...message });
      expect(sendMock).not.toHaveBeenCalled();
    });

    it("sends as the mailbox itself when EMAIL_FROM isn't set", async () => {
      process.env.SMTP_USER = "no-reply@ratnavue.com";
      process.env.SMTP_PASSWORD = "secret";
      delete process.env.EMAIL_FROM;
      sendMailMock.mockResolvedValue({ messageId: "1" });
      const { sendEmail } = await import("@/lib/email");

      await sendEmail(message);

      expect(sendMailMock).toHaveBeenCalledWith(expect.objectContaining({ from: "Ratnavue <no-reply@ratnavue.com>" }));
    });

    it("uses STARTTLS on 587", async () => {
      process.env.SMTP_USER = "no-reply@ratnavue.com";
      process.env.SMTP_PASSWORD = "secret";
      process.env.SMTP_PORT = "587";
      sendMailMock.mockResolvedValue({ messageId: "1" });
      const { sendEmail } = await import("@/lib/email");

      await sendEmail(message);

      expect(createTransportMock).toHaveBeenCalledWith(expect.objectContaining({ port: 587, secure: false, requireTLS: true }));
    });

    it("reports a failed send instead of throwing", async () => {
      process.env.SMTP_USER = "no-reply@ratnavue.com";
      process.env.SMTP_PASSWORD = "wrong";
      sendMailMock.mockRejectedValue(new Error("Invalid login: 535 Authentication failed"));
      const { sendEmail } = await import("@/lib/email");

      expect(await sendEmail(message)).toEqual({ ok: false, error: "Invalid login: 535 Authentication failed" });
    });
  });
});
