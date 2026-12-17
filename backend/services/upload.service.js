/**
 * Cloudinary / Upload Service
 * Primary: Cloudinary (when CLOUDINARY_CLOUD_NAME is set)
 * Fallback: returns local file path for disk-stored uploads
 */

const cloudinary = require('cloudinary').v2;
const fs = require('fs');
const path = require('path');
const AppError = require('../utils/AppError');

const isCloudinaryConfigured = () =>
  !!(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  );

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
}

/**
 * Upload a file (image or document) and return a public URL.
 * @param {string} localFilePath - Absolute path to the temp file on disk
 * @param {string} folder - Cloudinary folder (e.g., 'avatars', 'attachments')
 * @returns {{ url: string, publicId: string|null }}
 */
const uploadFile = async (localFilePath, folder = 'sprint-hive', options = {}) => {
  if (!isCloudinaryConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      if (localFilePath) {
        fs.unlink(localFilePath, () => {});
      }
      throw new AppError(
        'File storage is not configured on this server. Please configure Cloudinary.',
        503
      );
    }
    // Return relative URL for local disk storage in development/test only
    const relativePath = path.relative(
      path.join(__dirname, '..'),
      localFilePath
    );
    return {
      url: `/${relativePath.replace(/\\/g, '/')}`,
      publicId: null,
      provider: 'local',
    };
  }

  try {
    const uploadOpts = {
      folder,
      resource_type: options.resourceType || 'auto',
      ...(options.accessType ? { type: options.accessType } : {}),
    };
    const result = await cloudinary.uploader.upload(localFilePath, uploadOpts);

    return {
      url: result.secure_url,
      publicId: result.public_id,
      provider: 'cloudinary',
    };
  } finally {
    // Always clean up local temp file after Cloudinary upload attempt (success or failure)
    if (localFilePath) {
      fs.unlink(localFilePath, () => {});
    }
  }
};

/**
 * Generate a short-lived signed URL for private/authenticated Cloudinary assets.
 */
const getSignedDownloadUrl = (publicId, { resourceType = 'raw', deliveryType = 'authenticated', expiresInSeconds = 300 } = {}) => {
  if (!isCloudinaryConfigured() || !publicId) return null;
  const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
  return cloudinary.url(publicId, {
    resource_type: resourceType,
    type: deliveryType,
    sign_url: true,
    secure: true,
    expires_at: expiresAt,
  });
};

/**
 * Delete a file from Cloudinary by public ID.
 * No-op if using local storage.
 */
const deleteFile = async (publicId, options = {}) => {
  if (!isCloudinaryConfigured() || !publicId) return;
  await cloudinary.uploader.destroy(publicId, options);
};

module.exports = { uploadFile, deleteFile, getSignedDownloadUrl, isCloudinaryConfigured };
