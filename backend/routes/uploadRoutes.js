const path = require('node:path');
const express = require('express');
const mongoose = require('mongoose');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const Conversation = require('../models/Conversation');
const { authenticate } = require('../middleware/authenticate');

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const TYPES = {
  'image/jpeg': { kind: 'image', extensions: ['.jpg', '.jpeg'] },
  'image/png': { kind: 'image', extensions: ['.png'] },
  'image/webp': { kind: 'image', extensions: ['.webp'] },
  'image/gif': { kind: 'image', extensions: ['.gif'] },
  'application/pdf': { kind: 'document', extensions: ['.pdf'] },
  'text/plain': { kind: 'document', extensions: ['.txt'] },
  'application/msword': { kind: 'document', extensions: ['.doc'] },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { kind: 'document', extensions: ['.docx'] },
  'application/vnd.ms-excel': { kind: 'document', extensions: ['.xls'] },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': { kind: 'document', extensions: ['.xlsx'] },
  'application/vnd.ms-powerpoint': { kind: 'document', extensions: ['.ppt'] },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': { kind: 'document', extensions: ['.pptx'] },
};

function sanitizeFilename(value) {
  return path.basename(value || 'attachment').replace(/[\u0000-\u001f]/g, '').slice(0, 255) || 'attachment';
}

function createUploadRouter({
  ConversationModel = Conversation,
  authMiddleware = authenticate,
  uploader = cloudinary.uploader,
  env = process.env,
} = {}) {
  const router = express.Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_SIZE, files: 1 },
    fileFilter(_request, file, callback) {
      const type = TYPES[file.mimetype];
      const extension = path.extname(file.originalname).toLowerCase();
      if (!type || !type.extensions.includes(extension)) return callback(new Error('Unsupported file type. Choose a JPG, PNG, WEBP, GIF, PDF, TXT, DOC, DOCX, XLS, XLSX, PPT, or PPTX file.'));
      file.connectxKind = type.kind;
      return callback(null, true);
    },
  });

  router.use(authMiddleware);
  router.post('/', upload.single('file'), async (request, response, next) => {
    const { conversationId } = request.body || {};
    if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) return response.status(400).json({ error: 'A valid conversation ID is required.' });
    if (!request.file) return response.status(400).json({ error: 'Choose a file to upload.' });
    if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
      return response.status(503).json({ error: 'Media uploads are not configured on the backend.' });
    }

    try {
      const conversation = await ConversationModel.findById(conversationId);
      if (!conversation || !conversation.participants.some((participant) => String(participant._id || participant) === String(request.auth.userId))) {
        return response.status(404).json({ error: 'Conversation not found.' });
      }
      const originalName = sanitizeFilename(request.file.originalname);
      const resourceType = request.file.connectxKind === 'image' ? 'image' : 'raw';
      cloudinary.config({ cloud_name: env.CLOUDINARY_CLOUD_NAME, api_key: env.CLOUDINARY_API_KEY, api_secret: env.CLOUDINARY_API_SECRET, secure: true });
      const result = await new Promise((resolve, reject) => {
        const stream = uploader.upload_stream({
          folder: 'connectx',
          resource_type: resourceType,
          use_filename: true,
          unique_filename: true,
          filename_override: originalName,
        }, (error, uploaded) => error ? reject(error) : resolve(uploaded));
        stream.end(request.file.buffer);
      });
      return response.status(201).json({ media: {
        kind: request.file.connectxKind,
        url: result.secure_url,
        publicId: result.public_id,
        filename: originalName,
        mimeType: request.file.mimetype,
        size: request.file.size,
        format: result.format || path.extname(originalName).slice(1).toLowerCase(),
      } });
    } catch (error) { return next(error); }
  });

  router.use((error, _request, response, _next) => {
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') return response.status(413).json({ error: 'Files must be 10 MB or smaller.' });
    if (error.message?.startsWith('Unsupported file type')) return response.status(400).json({ error: error.message });
    return response.status(500).json({ error: 'Could not upload this file.' });
  });
  return router;
}

module.exports = { createUploadRouter, MAX_FILE_SIZE, TYPES, sanitizeFilename };
