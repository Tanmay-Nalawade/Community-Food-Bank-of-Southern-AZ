const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

const photoDirectory = process.env.VEHICLE_PHOTO_DIR || "/app/uploads/vehicles";
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 20 } }).single("photo");

function parsePhoto(req, res, next) {
  upload(req, res, (error) => {
    if (!error) return next();
    req.flash("error", error.code === "LIMIT_FILE_SIZE" ? "Photo must be 5 MB or smaller." : "Could not process the photo upload.");
    return res.redirect(req.params.id ? `/admin/vehicles/${req.params.id}` : "/admin/vehicles/add");
  });
}

async function savePhoto(file) {
  const data = file.buffer;
  let ext;
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) ext = "jpg";
  else if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) ext = "png";
  else if (data.length >= 12 && data.toString("ascii", 0, 4) === "RIFF" && data.toString("ascii", 8, 12) === "WEBP") ext = "webp";
  else throw new Error("Choose a JPEG, PNG, or WebP image.");
  await fs.mkdir(photoDirectory, { recursive: true });
  const name = `${crypto.randomUUID()}.${ext}`;
  await fs.writeFile(path.join(photoDirectory, name), data, { flag: "wx" });
  return `/uploads/vehicles/${name}`;
}

async function removePhoto(url) {
  const name = url?.match(/^\/uploads\/vehicles\/([0-9a-f-]{36}\.(?:jpg|png|webp))$/i)?.[1];
  if (name) await fs.unlink(path.join(photoDirectory, name)).catch((error) => {
    if (error.code !== "ENOENT") console.error("Could not remove vehicle photo:", error);
  });
}

module.exports = { photoDirectory, parsePhoto, savePhoto, removePhoto };
