const User = require('../models/User');
const express = require('express');
const router = express.Router();
const verifyToken = require('../middleware/verifyHospitalToken');
const Hospital = require('../models/Hospital');
const cloudinary = require('cloudinary').v2;
const multer = require('multer');

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const storage = multer.memoryStorage();
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

// POST /api/hospital/register
router.post('/register', verifyToken, async (req, res) => {
  try {
    const {
      name, type, address, city, pincode,
      phone, contactPersonName, contactPersonDesignation,
      gstNumber, bloodBankLicense, location, registrationCertUrl,
    } = req.body;

    const { uid: firebaseUid, email } = req;
    if (!firebaseUid || !name || !email) {
      return res.status(400).json({ error: 'Account ID, name and email are required' });
    }

    if (await User.exists({ firebaseUid })) {
      return res.status(403).json({ error: 'This account belongs to the other portal.' });
    }
    const existing = await Hospital.findOne({ firebaseUid }).lean();
    if (existing) return res.json(existing);

    const hospital = await Hospital.create({
      firebaseUid, name, type: type || 'Private',
      address: address || '',
      location: location || { lat: 0, lng: 0 },
      phone: phone || '', email,
      contactPersonName: contactPersonName || '',
      contactPersonDesignation: contactPersonDesignation || '',
      gstNumber: gstNumber || '',
      bloodBankLicense: bloodBankLicense || false,
      registrationCertUrl: registrationCertUrl || null,
      verificationStatus: 'pending',
    });
    return res.status(201).json(hospital);
  } catch (err) {
    return res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/hospital/profile
router.get('/profile', verifyToken, async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    const { uid } = req;
    const hospital = await Hospital.findOne({ firebaseUid: uid }).lean();
    if (!hospital && await User.exists({ firebaseUid: uid })) {
      return res.status(403).json({ error: 'Use the other portal.' });
    }
    if (!hospital) return res.status(404).json({ error: 'Hospital not found' });
    return res.json(hospital);
  } catch (err) {
    return res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/hospital/upload — upload doc to Cloudinary
router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file provided' });
    const result = await new Promise((resolve, reject) => {
      cloudinary.uploader.upload_stream(
        { folder: 'docnest/documents', resource_type: 'auto' },
        (error, result) => { if (error) reject(error); else resolve(result); }
      ).end(req.file.buffer);
    });
    return res.json({ url: result.secure_url });
  } catch (err) {
    console.error('Upload error:', err);
    return res.status(500).json({ error: 'Upload failed' });
  }
});

module.exports = router;
