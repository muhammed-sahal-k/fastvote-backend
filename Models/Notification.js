// import mongoose from "mongoose";

// const { Schema } = mongoose;

// const ChangedFieldSchema = new Schema(
//   {
//     field: { type: String, default: "" },
//     oldValue: { type: Schema.Types.Mixed, default: null },
//     newValue: { type: Schema.Types.Mixed, default: null },
//   },
//   { _id: false }
// );

// const RedirectSchema = new Schema(
//   {
//     open: { type: String, default: "" }, // "profile_readonly" | "officer_profile_readonly" etc.
//     highlight: { type: [String], default: [] },

//     path: { type: String, default: "" }, // "/voter/dashboard" | "/officer/dashboard"
//     screen: { type: String, default: "" },
//     focusField: { type: String, default: "" },
//   },
//   { _id: false, strict: false }
// );

// const MetaSchema = new Schema(
//   {
//     electionId: { type: Schema.Types.ObjectId, ref: "elections" },
//     requestId: { type: Schema.Types.ObjectId, ref: "editrequests" },
//     voterId: { type: Schema.Types.ObjectId, ref: "voters" },
//     officerUserId: { type: Schema.Types.ObjectId, ref: "users" },
//     offlineVoteId: { type: Schema.Types.ObjectId, ref: "offlinevotes" },

//     changedFields: { type: [ChangedFieldSchema], default: [] },

//     redirect: { type: RedirectSchema, default: () => ({}) },
//   },
//   { _id: false, strict: false }
// );


// const NotificationSchema = new Schema(
//   {
//     userId: { type: Schema.Types.ObjectId, ref: "users", required: true },
//     title: { type: String, required: true },
//     message: { type: String, required: true },

//     type: {
//       type: String,
//       enum: [
//         "USER_BLOCKED",
//         "USER_UNBLOCKED",

//         "EDIT_REQUEST_APPROVED",
//         "EDIT_REQUEST_REJECTED",
//         "ADMIN_EDITED_PROFILE",

//         "OFFLINE_VOTE_MARKED",

//         "ELECTION_PAUSED",
//         "ELECTION_RESUMED",

//         // ✅ NEW (ADD/UPDATE/DELETE/ONGOING)
//         "ELECTION_CREATED",
//         "ELECTION_UPDATED",
//         "ELECTION_DELETED",
//         "ELECTION_ONGOING",
//       ],
//       required: true,
//     },

//     meta: { type: MetaSchema, default: () => ({}) },

//     isRead: { type: Boolean, default: false },
//     readAt: { type: Date, default: null },
//   },
//   { timestamps: true }
// );

// NotificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

// export default mongoose.model("notifications", NotificationSchema);





















































































































// import mongoose from "mongoose";
// const { Schema } = mongoose;

// const ChangedFieldSchema = new Schema(
//   {
//     field: { type: String, default: "" },
//     oldValue: { type: Schema.Types.Mixed, default: null },
//     newValue: { type: Schema.Types.Mixed, default: null },
//   },
//   { _id: false }
// );

// const RedirectSchema = new Schema(
//   {
//     open: { type: String, default: "" },
//     highlight: { type: [String], default: [] },
//     path: { type: String, default: "" },
//     screen: { type: String, default: "" },
//     focusField: { type: String, default: "" },
//   },
//   { _id: false, strict: false }
// );

// const MetaSchema = new Schema(
//   {
//     electionId: { type: Schema.Types.ObjectId, ref: "elections" },
//     requestId: { type: Schema.Types.ObjectId, ref: "editrequests" },
//     voterId: { type: Schema.Types.ObjectId, ref: "voters" },
//     officerUserId: { type: Schema.Types.ObjectId, ref: "users" },
//     offlineVoteId: { type: Schema.Types.ObjectId, ref: "offlinevotes" },

//     // ✅ new meta ids
//     reportId: { type: Schema.Types.ObjectId, ref: "reports" },
//     candidateId: { type: Schema.Types.ObjectId, ref: "candidates" },
//     roUserId: { type: Schema.Types.ObjectId, ref: "users" },

//     changedFields: { type: [ChangedFieldSchema], default: [] },
//     redirect: { type: RedirectSchema, default: () => ({}) },
//   },
//   { _id: false, strict: false }
// );

// const NotificationSchema = new Schema(
//   {
//     userId: { type: Schema.Types.ObjectId, ref: "users", required: true },
//     title: { type: String, required: true },
//     message: { type: String, required: true },

//     type: {
//       type: String,
//       enum: [
//         "USER_BLOCKED",
//         "USER_UNBLOCKED",

//         // edit request lifecycle
//         "EDIT_REQUEST_CREATED",
//         "EDIT_REQUEST_APPROVED",
//         "EDIT_REQUEST_REJECTED",
//         "ADMIN_EDITED_PROFILE",

//         // officer report
//         "OFFICER_REPORTED_VOTER",

//         // offline votes
//         "OFFLINE_VOTE_MARKED",

//         // elections
//         "ELECTION_PAUSED",
//         "ELECTION_RESUMED",
//         "ELECTION_CREATED",
//         "ELECTION_UPDATED",
//         "ELECTION_DELETED",
//         "ELECTION_ONGOING",

//         // candidates by RO
//         "CANDIDATE_ADDED",
//         "CANDIDATE_UPDATED",
//         "CANDIDATE_DELETED",

//         // RO invite login
//         "RO_INVITE_LOGIN",
//       ],
//       required: true,
//     },

//     meta: { type: MetaSchema, default: () => ({}) },

//     isRead: { type: Boolean, default: false },
//     readAt: { type: Date, default: null },
//   },
//   { timestamps: true }
// );

// NotificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

// export default mongoose.model("notifications", NotificationSchema);

























































import mongoose from "mongoose";
const { Schema } = mongoose;

const ChangedFieldSchema = new Schema(
  {
    field: { type: String, default: "" },
    oldValue: { type: Schema.Types.Mixed, default: null },
    newValue: { type: Schema.Types.Mixed, default: null },
  },
  { _id: false }
);

const RedirectSchema = new Schema(
  {
    open: { type: String, default: "" },
    highlight: { type: [String], default: [] },
    path: { type: String, default: "" },
    screen: { type: String, default: "" },
    focusField: { type: String, default: "" },
  },
  { _id: false, strict: false }
);

const MetaSchema = new Schema(
  {
    electionId: { type: Schema.Types.ObjectId, ref: "Election" },
    requestId: { type: Schema.Types.ObjectId, ref: "EditRequest" },
    voterId: { type: Schema.Types.ObjectId, ref: "Voter" },
    officerUserId: { type: Schema.Types.ObjectId, ref: "User" },
    offlineVoteId: { type: Schema.Types.ObjectId, ref: "OfflineVote" },

    reportId: { type: Schema.Types.ObjectId, ref: "Report" },
    candidateId: { type: Schema.Types.ObjectId, ref: "Candidate" },
    roUserId: { type: Schema.Types.ObjectId, ref: "User" },

    changedFields: { type: [ChangedFieldSchema], default: [] },
    redirect: { type: RedirectSchema, default: () => ({}) },
  },
  { _id: false, strict: false }
);

const NotificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },

    title: { type: String, required: true },
    message: { type: String, required: true },

    type: {
      type: String,
      enum: [
        "USER_BLOCKED",
        "USER_UNBLOCKED",

        "EDIT_REQUEST_CREATED",
        "EDIT_REQUEST_APPROVED",
        "EDIT_REQUEST_REJECTED",
        "ADMIN_EDITED_PROFILE",

        "OFFICER_REPORTED_VOTER",
        "OFFLINE_VOTE_MARKED",

        "ELECTION_PAUSED",
        "ELECTION_RESUMED",
        "ELECTION_CREATED",
        "ELECTION_UPDATED",
        "ELECTION_DELETED",
        "ELECTION_ONGOING",

        "CANDIDATE_ADDED",
        "CANDIDATE_UPDATED",
        "CANDIDATE_DELETED",

        "RO_INVITE_LOGIN",
      ],
      required: true,
    },

    meta: { type: MetaSchema, default: () => ({}) },

    isRead: { type: Boolean, default: false },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

NotificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

// ✅ prevent overwrite model error in dev hot-reload
export default mongoose.models.Notification ||
  mongoose.model("Notification", NotificationSchema);