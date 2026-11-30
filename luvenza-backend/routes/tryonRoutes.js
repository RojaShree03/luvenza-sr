const express = require('express');
const router = express.Router();
const auth = require('../middleware/authMiddleware');
const roles = require('../middleware/roleMiddleware');
const upload = require('../middleware/uploadMiddleware');
const model = require('../services/imageGenerationService');
const controller = require('../controllers/tryonController');

const receivePhotos = upload.fields([{ name: 'previewImage', maxCount: 1 }, { name: 'garmentImage', maxCount: 1 }]);
router.use(auth, roles('customer'));
router.get('/status', (_req, res) => res.json({ available: model.isConfigured }));
let receiving = false;
router.post('/generate', (req, res, next) => {
    // Allow the bounded CUDA attempt plus its CPU fallback; upload is separately limited below.
    req.setTimeout(46 * 60_000);
    res.setTimeout(46 * 60_000);
    if (!model.isConfigured) return res.status(503).json({ code: 'TRYON_PROVIDER_NOT_CONFIGURED', message: 'Local try-on setup is incomplete.' });
    if (receiving) return res.status(429).json({ code: 'TRYON_BUSY', message: 'A preview is already in progress.' });
    receiving = true;
    const deadline = setTimeout(() => req.destroy(), 60_000);
    const release = () => { clearTimeout(deadline); receiving = false; };
    res.once('close', release);
    receivePhotos(req, res, error => {
        clearTimeout(deadline);
        if (error) return res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ message: 'Upload one JPEG, PNG or WebP per field, up to 5 MB each.' });
        next();
    });
}, controller.generateTryOn);
router.get('/history/:customizationId', controller.getTryOnHistory);
router.get('/remaining/:customizationId', controller.getRemainingGenerations);
module.exports = router;
