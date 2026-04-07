


import mongoose from "mongoose";

const ElectionSchema = new mongoose.Schema(
  {
    election_name: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true, lowercase: true },
year: { type: Number, required: true },


    election_type: {
      type: String,
      required: true,
      enum: ["ASSEMBLY_ELECTION", "LOKSABHA_ELECTION"],
      // ✅ NO unique here
    },

    start_date: { type: Date, required: true },
    end_date: { type: Date, required: true },

    start_time: { type: String, required: true }, // "HH:MM"
    end_time: { type: String, required: true },   // "HH:MM"

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

    isPaused: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model("Election", ElectionSchema);







