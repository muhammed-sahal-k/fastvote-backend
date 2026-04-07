import mongoose from "mongoose";

const AdminSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    unique: true   // one user = one voter
  },

  photo: { type: String},
});

export default mongoose.models.Administrator || mongoose.model("Administrator", AdminSchema);
