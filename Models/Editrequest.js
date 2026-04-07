// // Models/EditRequest.js
// import mongoose from "mongoose";

// const EditRequestSchema = new mongoose.Schema(
//   {
//     userId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       required: true
//     },

//     role: {
//       type: String,
//       enum: ["voter", "polling officer","returning officer"],
//       required: true
//     },

//     requested_fields: {
//       type: Object, // key:value pairs user wants to change
//       required: true
//     },

//     reason: {
//       type: String,
//       required: true
//     },

//     status: {
//       type: String,
//       enum: ["PENDING", "APPROVED", "REJECTED"],
//       default: "PENDING"
//     },
 

//     adminRemarks: String,
//     reviewedBy: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User"
//     },
//     reviewedAt: Date
//   },
//   { timestamps: true }
// );

// export default mongoose.model("EditRequest", EditRequestSchema);














// Models/EditRequest.js
import mongoose from "mongoose";

const ChangedFieldSchema = new mongoose.Schema(
  {
    field: { type: String, required: true },
    oldValue: { type: mongoose.Schema.Types.Mixed, default: null },
    newValue: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { _id: false }
);

const EditRequestSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    role: {
      type: String,
      enum: ["voter", "polling officer", "returning officer"],
      required: true,
    },

    requested_fields: {
      type: mongoose.Schema.Types.Mixed, // ✅ better than Object
      required: true,
    },

    reason: {
      type: String,
      required: true,
    },

    status: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED"],
      default: "PENDING",
    },

    // ✅ NEW: store changes so voter dashboard can show old/new after refresh
    changedFields: {
      type: [ChangedFieldSchema],
      default: [],
    },

    adminRemarks: {
      type: String,
      default: "",
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    reviewedAt: Date,
  },
  { timestamps: true }
);

export default mongoose.model("EditRequest", EditRequestSchema);