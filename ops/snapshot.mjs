// Stream an export into AES-256-GCM. Never write an unencrypted backup to Git.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { createGzip, createGunzip } from "node:zlib";
import fs from "node:fs";
import { pipeline } from "node:stream/promises";
const [op, input, output] = process.argv.slice(2);
const key = Buffer.from(process.env.BACKUP_KEY || "", "base64");
if (key.length !== 32 || !["seal", "open"].includes(op) || !input || !output)
  throw Error(
    "BACKUP_KEY (base64 32 bytes) and seal|open input output required",
  );
if (fs.existsSync(output)) throw Error("Output already exists");
const mode = { flags: "wx", mode: 0o600 };
if (op === "seal") {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key, iv);
  fs.writeFileSync(output, Buffer.concat([Buffer.from("BLK1"), iv]), {
    mode: 0o600,
    flag: "wx",
  });
  await pipeline(
    fs.createReadStream(input),
    createGzip(),
    cipher,
    fs.createWriteStream(output, { flags: "a" }),
  );
  fs.appendFileSync(output, cipher.getAuthTag());
} else {
  const file = fs.openSync(input, "r"),
    header = Buffer.alloc(16),
    tag = Buffer.alloc(16),
    size = fs.fstatSync(file).size;
  fs.readSync(file, header, 0, 16, 0);
  fs.readSync(file, tag, 0, 16, size - 16);
  fs.closeSync(file);
  if (header.toString("ascii", 0, 4) !== "BLK1") throw Error("Unknown format");
  const decrypt = createDecipheriv("aes-256-gcm", key, header.subarray(4));
  decrypt.setAuthTag(tag);
  const tmp = output + ".partial-" + randomBytes(6).toString("hex");
  try {
    await pipeline(
      fs.createReadStream(input, { start: 16, end: size - 17 }),
      decrypt,
      createGunzip(),
      fs.createWriteStream(tmp, mode),
    );
    fs.linkSync(tmp, output);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
