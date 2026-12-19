import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { connectDatabase, disconnectDatabase } from "../../config/database.ts";
import { readAdminAuthConfig } from "../../config/admin-auth.ts";
import { base32Encode } from "./admin.security.ts";
import { provisionAdmin, resetAdminCredentials } from "./admin.service.ts";

async function hidden(prompt: string) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") throw new Error("Run this provisioning command from an interactive terminal.");
  stdout.write(prompt);
  stdin.setRawMode(true); stdin.resume();
  return await new Promise<string>((resolve, reject) => {
    let value = "";
    const finish = (error?: Error) => { stdin.removeListener("data", receive); stdin.setRawMode(false); stdout.write("\n"); if (error) reject(error); else resolve(value); };
    const receive = (chunk: Buffer) => {
      for (const byte of chunk) {
        if (byte === 3) return finish(new Error("Cancelled."));
        if (byte === 13 || byte === 10) return finish();
        if (byte === 8 || byte === 127) value = value.slice(0, -1);
        else if (byte >= 32 && byte <= 126 && value.length < 128) value += String.fromCharCode(byte);
      }
    };
    stdin.on("data", receive);
    stdin.once("error", finish);
  });
}

async function main() {
  let userId: string | undefined;
  try {
    const uri = process.env.MONGODB_URI;
    if (!uri) throw new Error("Set MONGODB_URI in the backend environment.");
    const config = readAdminAuthConfig(process.env);
    if (!config) throw new Error("Set ADMIN_JWT_ACCESS_SECRET and ADMIN_MFA_ENCRYPTION_KEY first.");
    const target = new URL(uri);
    const databaseName = target.pathname.replace(/^\//, "") || "(missing database name)";
    console.info(`MongoDB target: ${target.hostname}/${databaseName}`);
    const reset = process.argv[2] === "reset";
    const rl = createInterface({ input: stdin, output: stdout });
    const confirmed = (await rl.question("Type the database name to confirm this provisioning target: ")).trim();
    if (confirmed !== databaseName) { rl.close(); throw new Error("Database target confirmation did not match."); }
    const fullName = reset ? "" : (await rl.question("Administrator full name: ")).trim();
    const phoneNumber = (await rl.question("Administrator Indian mobile number: ")).trim();
    rl.close();
    const password = await hidden("Password (14+ characters, mixed case, digit and symbol; hidden): ");
    const confirmation = await hidden("Confirm password: ");
    if (password !== confirmation) throw new Error("Passwords do not match.");
    const totpSecret = base32Encode(randomBytes(20));
    await connectDatabase(uri);
    userId = reset
      ? await resetAdminCredentials(phoneNumber, password, totpSecret, config)
      : await provisionAdmin({ fullName, phoneNumber, password, totpSecret }, config);
    const label = encodeURIComponent(`Krishiora:${phoneNumber}`);
    const issuer = encodeURIComponent(config.totpIssuer);
    const otpAuthUri = `otpauth://totp/${label}?secret=${totpSecret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
    console.info(`Administrator credentials ${reset ? "reset" : "provisioned"}. Store the following authenticator setup URI securely; it is shown only once:`);
    console.info(otpAuthUri);
    console.info(`Account reference: ${userId}`);
    console.info("The administrator must add this secret to an authenticator app. No OTP, password or MFA secret is written to application logs or database in plaintext.");
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Administrator provisioning failed.");
    process.exitCode = 1;
  } finally { await disconnectDatabase().catch(() => undefined); }
}

if (import.meta.main) await main();
