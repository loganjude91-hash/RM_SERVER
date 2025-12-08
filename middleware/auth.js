import jwt from 'jsonwebtoken';
import Administrator from '../models/Administrator.js';

export const authenticate = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1] || req.headers['x-auth-token'];
    
    if (!token) {
      return res.status(401).json({ message: 'No token, authorization denied' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
    // _id is now Int32 (Number), findById accepts number or string
    const admin = await Administrator.findById(Number(decoded.userId) || decoded.userId);
    
    if (!admin || admin.status !== 'Enable') {
      return res.status(401).json({ message: 'Token is not valid or administrator is inactive' });
    }

    req.user = admin;
    next();
  } catch (error) {
    res.status(401).json({ message: 'Token is not valid' });
  }
};

