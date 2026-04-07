export default function isAdminOrOfficer(req, res, next) {
  const role = req.user?.role; // Auth middleware req.user set ചെയ്യണം
  if (role === "Admin" || role === "polling officer" || role==="officer") return next();
  return res.status(403).json({ message: "Only admin/officer can access" });
}