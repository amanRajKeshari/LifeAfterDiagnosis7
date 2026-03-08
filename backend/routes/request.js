const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const DonationRequest = require('../models/DonationRequest');

const axios = require('axios');
const Donor = require('../models/Donor');
const NotificationService = require('../services/notificationService');

// CREATE NEW REQUEST & TRIGGER AI MATCHING
router.post('/', async (req, res) => {
    try {
        const newRequest = new DonationRequest(req.body);
        const request = await newRequest.save();

        // 1. Fetch available donors from DB
        const availableDonors = await Donor.find({ isAvailable: true }).select('-password');
        
        // 2. Fetch hospital coordinates for accurate distance
        let req_lat = 0, req_lng = 0;
        const Hospital = require('../models/Hospital');
        if (request.hospitalId) {
            const hospital = await Hospital.findById(request.hospitalId);
            if (hospital && hospital.location && hospital.location.coordinates) {
                req_lng = hospital.location.coordinates[0];
                req_lat = hospital.location.coordinates[1];
            }
        }

        // 3. Format payload for Python AI Microservice
        const aiPayload = {
            request: {
                bloodGroup: request.bloodGroup,
                donationType: request.donationType,
                req_lat: req_lat,
                req_lng: req_lng
            },
            donors: availableDonors,
            limit: 5 // Top 5 best matches
        };

        // 4. Hit Python AI Service running on Port 8000
        let matchedDonors = [];
        try {
            console.log("\n[Node Backend] Firing Request to AI Matching Engine (Port 8000)...");
            const aiResponse = await axios.post('http://localhost:8000/match', aiPayload);
            matchedDonors = aiResponse.data.matches || [];
            console.log(`[Node Backend] AI Returned ${matchedDonors.length} mathematically ranked optimal donors!`);
        } catch (aiError) {
            console.error("[Node Backend] AI Engine offline or error:", aiError.message);
        }

        // 5. Instantly Dispatch the Automated Webhook Notifications (Fire and Forget)
        if (matchedDonors.length > 0) {
            NotificationService.dispatchDonorMatches(request, matchedDonors).catch(err => 
                console.error("Background Notification Error:", err)
            );
        }

        res.status(201).json({ 
            message: 'Request submitted successfully and evaluated by AI', 
            request,
            aiMatches: matchedDonors 
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
});

// GET REQUESTS BY STATUS (Hospital only)
router.get('/:status', auth, async (req, res, next) => {
    try {
        // Prevent collision with specific routes
        if (!['pending', 'approved', 'rejected', 'completed'].includes(req.params.status)) {
            return next();
        }

        if (req.user.role !== 'hospital') return res.status(403).json({ message: 'Access denied' });

        const requests = await DonationRequest.find({ 
            hospitalId: req.user.id, 
            status: req.params.status 
        }).sort({ createdAt: -1 });

        res.json(requests);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
});

// APPROVE REQUEST
router.put('/:id/approve', auth, async (req, res) => {
    try {
        if (req.user.role !== 'hospital') return res.status(403).json({ message: 'Access denied' });

        const request = await DonationRequest.findOneAndUpdate(
            { _id: req.params.id, hospitalId: req.user.id },
            { status: 'approved' },
            { new: true }
        );

        if (!request) return res.status(404).json({ message: 'Request not found or unauthorized' });

        res.json({ message: 'Request approved', request });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
});

// REJECT REQUEST
router.put('/:id/reject', auth, async (req, res) => {
    try {
        if (req.user.role !== 'hospital') return res.status(403).json({ message: 'Access denied' });

        const request = await DonationRequest.findOneAndUpdate(
            { _id: req.params.id, hospitalId: req.user.id },
            { status: 'rejected', rejectionReason: req.body.reason || '' },
            { new: true }
        );

        if (!request) return res.status(404).json({ message: 'Request not found or unauthorized' });

        res.json({ message: 'Request rejected', request });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
});

// COMPLETE REQUEST
router.put('/:id/complete', auth, async (req, res) => {
    try {
        if (req.user.role !== 'hospital') return res.status(403).json({ message: 'Access denied' });

        const request = await DonationRequest.findOneAndUpdate(
            { _id: req.params.id, hospitalId: req.user.id },
            { status: 'completed' },
            { new: true }
        );

        if (!request) return res.status(404).json({ message: 'Request not found or unauthorized' });

        res.json({ message: 'Request completed', request });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
});

module.exports = router;
