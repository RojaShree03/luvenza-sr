const multer = require('multer');
const os = require('node:os');
const { randomUUID } = require('node:crypto');

const storage = multer.diskStorage({
    destination: os.tmpdir(),
    filename: (_req, _file, cb) => cb(null, 'luvenza-photo-' + randomUUID())
});
const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
module.exports = multer({
    storage,
    fileFilter: (_req, file, cb) => imageTypes.has(file.mimetype) ? cb(null, true) : cb(new Error('Invalid image type')),
    limits: { files: 2, fields: 3, parts: 6, fieldSize: 4096, fileSize: 5 * 1024 * 1024 }
});
