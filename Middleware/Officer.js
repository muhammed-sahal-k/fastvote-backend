export default function isOfficer(req, res, next) {
  if (!req.user) return res.status(401).json({ msg: "Unauthorized" });

  if (req.user.role !== "polling officer") {
    return res.status(403).json({ msg: "Polling officer access only" });
  }


  return next();
}