export default function isReturningOfficer(req, res, next) {
  if (req.user?.role !== "returning officer") {
    return res.status(403).json({ msg: "Returning officer access only" });
  }
  next();
}