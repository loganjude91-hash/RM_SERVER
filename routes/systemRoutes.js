import express from 'express';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();
router.use(authenticate);

// Placeholder routes for system settings
router.get('/carousel', async (req, res) => {
  res.json({ data: [], total: 0, message: 'System routes not yet implemented' });
});

export default router;

