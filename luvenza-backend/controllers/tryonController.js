
const mongoose = require('mongoose');
const fs = require('fs/promises');

const Customization = require('../models/customization');
const TryOn = require('../models/tryOn');
const generateOutfitPreview = require('../services/imageGenerationService');

const MAX_GENERATIONS = 3;

const generateTryOn = async (req, res) => {
    const person = req.files?.previewImage?.[0] || req.file;
    const garment = req.files?.garmentImage?.[0];
    const cancel = new AbortController();
    const onClose = () => { if (!res.writableEnded) cancel.abort(); };
    res.once?.('close', onClose);
    try {
        const customerId = req.user._id;
        const { customizationId, category } = req.body;
        if (!mongoose.isObjectIdOrHexString(customizationId)) {
            return res.status(400).json({ success: false, message: 'Invalid customization ID' });
        }
        const owned = await Customization.findOne({ _id: customizationId, userId: customerId });
        if (!owned) return res.status(404).json({ success: false, message: 'Customization not found' });
        if (!generateOutfitPreview.isConfigured) {
            return res.status(503).json({ success: false, code: 'TRYON_PROVIDER_NOT_CONFIGURED', message: 'Local try-on setup is incomplete.' });
        }
        if (!person || !garment || !['tops', 'bottoms', 'one-pieces'].includes(category)) {
            return res.status(400).json({ success: false, message: 'Choose a garment category and upload both photos.' });
        }
        const filter = { customerId, customizationId };
        const limitReached = () => res.status(409).json({ success: false, message: 'Preview limit reached for this design.' });
        const previous = await TryOn.findOne(filter).select('generationCount maxGenerations').lean();
        if (previous && previous.generationCount >= previous.maxGenerations) return limitReached();
        const previewImage = await generateOutfitPreview({
            personPath: person.path, garmentPath: garment.path, category, signal: cancel.signal
        });
        if (cancel.signal.aborted) return;
        const preview = { previewImage, designConfiguration: { category }, generatedAt: new Date() };
        // Deterministic insert ID prevents duplicate new histories across API processes.
        try {
            await TryOn.updateOne(filter, { $setOnInsert: { ...filter, _id: customizationId,
                generationCount: 0, maxGenerations: MAX_GENERATIONS, generatedPreviews: [] } }, { upsert: true });
        } catch (error) { if (error.code !== 11000) throw error; }
        const updated = await TryOn.findOneAndUpdate({
            ...filter, $expr: { $lt: ['$generationCount', '$maxGenerations'] }
        }, { $inc: { generationCount: 1 }, $push: { generatedPreviews: preview } },
        { new: true, runValidators: true }).select('generationCount maxGenerations');
        if (!updated) return limitReached();
        return res.status(201).json({ success: true, data: { preview, generationCount: updated.generationCount,
            remainingGenerations: updated.maxGenerations - updated.generationCount } });
    } catch (error) {
        if (cancel.signal.aborted) return;
        if (error.statusCode && String(error.code).startsWith('TRYON_')) {
            return res.status(error.statusCode).json({ success: false, code: error.code, message: error.message });
        }
        return res.status(500).json({ success: false, message: 'Could not save or generate the local preview.' });
    } finally {
        res.off?.('close', onClose);
        await Promise.allSettled([person, garment].filter(Boolean).map(photo => fs.unlink(photo.path)));
    }
};

const getTryOnHistory = async (req, res) => {
    try {
        const { customizationId } = req.params;
        const customerId = req.user._id;

        // 1. Validate customization ID
        if (!mongoose.Types.ObjectId.isValid(customizationId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid customization ID'
            });
        }

        // 2. Verify customization ownership
        const customization = await Customization.findOne({
            _id: customizationId,
            userId: customerId
        });

        if (!customization) {
            return res.status(404).json({
                success: false,
                message: 'Customization not found'
            });
        }

        // 3. Find preview history
        const tryOn = await TryOn.findOne({
            customerId,
            customizationId
        });

        if (!tryOn) {
            return res.status(200).json({
                success: true,
                message: 'No preview history found',
                data: {
                    previews: [],
                    generationCount: 0,
                    maxGenerations: 3
                }
            });
        }

        // 4. Return previews in newest-first order
        const previews = [...tryOn.generatedPreviews].reverse();

        return res.status(200).json({
            success: true,
            message: 'Preview history retrieved successfully',
            data: {
                previews,
                generationCount: tryOn.generationCount,
                maxGenerations: tryOn.maxGenerations
            }
        });

    } catch (error) {
        console.error('Try-On History Error:', error);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve preview history'
        });
    }
};


const getRemainingGenerations = async (req, res) => {
    try {
        const { customizationId } = req.params;
        const customerId = req.user._id;

        // 1. Validate customization ID
        if (!mongoose.Types.ObjectId.isValid(customizationId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid customization ID'
            });
        }

        // 2. Verify customization ownership
        const customization = await Customization.findOne({
            _id: customizationId,
            userId: customerId
        });

        if (!customization) {
            return res.status(404).json({
                success: false,
                message: 'Customization not found'
            });
        }

        // 3. Find TryOn record
        const tryOn = await TryOn.findOne({
            customerId,
            customizationId
        });

        // 4. Calculate remaining previews
        const generationCount = tryOn
            ? tryOn.generationCount
            : 0;

        const maxGenerations = tryOn
            ? tryOn.maxGenerations
            : 3;

        const remainingGenerations = Math.max(
            0,
            maxGenerations - generationCount
        );

        return res.status(200).json({
            success: true,
            message: 'Remaining previews retrieved successfully',
            data: {
                generationCount,
                maxGenerations,
                remainingGenerations,
                providerConfigured: generateOutfitPreview.isConfigured,
                canGenerate: generateOutfitPreview.isConfigured && remainingGenerations > 0
            }
        });

    } catch (error) {
        console.error('Remaining Generations Error:', error);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve remaining previews'
        });
    }
};


module.exports = {
    generateTryOn,
    getTryOnHistory,
    getRemainingGenerations
};
