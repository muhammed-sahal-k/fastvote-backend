// Middleware/isVoter.js
export default function isVoter(req, res, next) {
  if (!req.user) return res.status(401).json({ msg: "Unauthorized" });

  if (req.user.role !== "voter") {
    return res.status(403).json({ msg: "Voter access only" });
  }

  return next();
}