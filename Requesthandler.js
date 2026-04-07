import mongoose from "mongoose";
import bcrypt from "bcrypt";
import crypto from "crypto";
import UserSchema from "./Models/User.js";
import sendOtpMail from "./Models/Otp.js";
import sendOtpSms from "./Models/Otpsms.js";
import VoterSchema from "./Models/Voter.js"
import OfficerSchema from "./Models/Officer.js"
import ElectionSchema from "./Models/Election.js";
import AdminSchema from "./Models/Adminstrater.js"
import EditRequestSchema from "./Models/Editrequest.js";
import ReturningOfficerSchema from "./Models/ReturningOfficer.js";
import sendInviteMail from "./Models/Sendinvitemail.js"
import ReturningOfficerAssignment from "./Models/ReturningOfficerAssignment.js";
import CandidateSchema from "./Models/Candidate.js";
import sendCandidateAddedMail from "./Models/SendCandidateMail.js";
import sendCandidateUpdatedMail from "./Models/SendCandidateUpdatedMail.js";
import sendCandidateDeletedMail from "./Models/SendCandidateDeletedMail.js";
import generateVoteCertificatePdf from "./Models/generateVoteCertificatePdf.js";
import OfflineVoteSchema from "./Models/OfflineVote.js";
import VoteAuthSessionSchema from "./Models/VoteAuthSession.js";
import NotificationSchema from "./Models/Notification.js";
import multer from "multer";


import Report from "./Models/Report.js";

import fs from "fs";
import path from "path";
import PDFDocument from "pdfkit";

import VoteSchema from "./Models/Vote.js";
import VoteCertificate from "./Models/VoteCertificate.js";



import { DateTime } from "luxon";


import pkg from 'jsonwebtoken'
const { sign } = pkg
// import ReturningOfficerSchema from "./Models/ReturningOfficer.js";






function isEmail(v = "") {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}
function isPhone(v = "") {
  // India basic: 10 digits (change if needed)
  return /^[6-9]\d{9}$/.test(v);
}
function generateOtp() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}





function CALCULATEELECTIONSTATUS(election) {
  const now = new Date();

  // pause check (optional but useful)
  if (election.isPaused) return "PAUSED";

  if (!election.start_date || !election.end_date) {
    return "UPCOMING";
  }

  // clone dates
  const start = new Date(election.start_date);
  const end = new Date(election.end_date);

  // set time properly
  const [startHour, startMin] = election.start_time.split(":").map(Number);
  const [endHour, endMin] = election.end_time.split(":").map(Number);

  start.setHours(startHour, startMin, 0, 0);
  end.setHours(endHour, endMin, 0, 0);

  if (now < start) return "UPCOMING";
  if (now >= start && now <= end) return "ONGOING";
  return "COMPLETED";
}







//////////////////////////////////////////////////////////////////////////////////////////////////////////


function makeOtp() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function normalizePhone(phone) {
  return (phone || "").replace(/\s+/g, "");
}

function normalizeRole(role) {
  return String(role || "").trim().toLowerCase();
}

// ✅ ANY election ongoing check (All India)
async function isAnyElectionOngoing() {
  const now = new Date();

  // minimize DB read: possible overlapping elections only
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);

  const todayEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);

  const possible = await ElectionSchema.find({
    isPaused: { $ne: true },
    start_date: { $lte: todayEnd },
    end_date: { $gte: todayStart },
  }).select("start_date end_date start_time end_time isPaused");

  return possible.some((e) => CALCULATEELECTIONSTATUS(e) === "ONGOING");
}

export async function REGISTER(req, res) {
  try {
    const { name, email, phone_number, pass, cpass, role } = req.body;

    if (!name || !pass || !cpass || !role) {
      return res.status(400).json({ msg: "name, pass, cpass, role are required" });
    }

    if (!email && !phone_number) {
      return res.status(400).json({ msg: "Email or phone number is required" });
    }

    if (pass !== cpass) {
      return res.status(400).json({ msg: "Password mismatch" });
    }

    const cleanRole = normalizeRole(role);

    // ✅ BLOCK ONLY VOTER WHEN ELECTION IS ONGOING
    if (cleanRole === "voter") {
      const ongoing = await isAnyElectionOngoing();
      if (ongoing) {
        return res.status(403).json({
          msg: "Voter registration is disabled while an election is ongoing. Please register after the election is completed.",
        });
      }
    }

    const phone = phone_number ? normalizePhone(phone_number) : null;

    // ✅ find existing user by email OR phone
    const existing = await UserSchema.findOne({
      $or: [
        ...(email ? [{ email }] : []),
        ...(phone ? [{ phone_number: phone }] : []),
      ],
    });

    const otp = makeOtp();
    const otpExpires = Date.now() + 5 * 60 * 1000;
    const hashed = await bcrypt.hash(pass, 10);

    // ✅ if exists and not verified -> resend OTP
    if (existing && existing.isVerified === false) {
      existing.otp = otp;
      existing.otpExpires = otpExpires;
      existing.pass = hashed;
      existing.role = cleanRole;

      await existing.save();

      if (existing.email) await sendOtpMail(existing.email, otp);
      else await sendOtpSms(existing.phone_number, otp);

      return res.status(200).json({ msg: "OTP resent", userId: existing._id });
    }

    // ✅ if already verified
    if (existing && existing.isVerified === true) {
      return res.status(409).json({ msg: "User already exists, please login" });
    }

    // ✅ create payload without null fields
    const userData = {
      name,
      pass: hashed,
      role: cleanRole,
      otp,
      otpExpires,
      isVerified: false,
      ...(email ? { email } : {}),
      ...(phone ? { phone_number: phone } : {}),
    };

    const user = await UserSchema.create(userData);

    if (email) await sendOtpMail(email, otp);
    else await sendOtpSms(phone, otp);

    return res.status(200).json({ msg: "OTP sent", userId: user._id });
  } catch (err) {
    console.log("REGISTER error:", err.message);
    return res.status(500).json({ error: err.message });
  }
}











//verify otp


export async function VERIFY_OTP(req, res) {
  try {
    const { email, phone_number, otp } = req.body;

    if ((!email && !phone_number) || !otp) {
      return res.status(400).json({ msg: "Email/phone and OTP required" });
    }

    const query = email ? { email } : { phone_number: normalizePhone(phone_number) };
    const user = await UserSchema.findOne(query);

    if (!user) return res.status(404).json({ msg: "User not found" });

    if (!user.otp || user.otp !== otp || user.otpExpires < Date.now()) {
      return res.status(400).json({ msg: "Invalid or expired OTP" });
    }

    user.isVerified = true;
    user.otp = null;
    user.otpExpires = null;
    await user.save();

    return res.status(200).json({ msg: "OTP verified successfully" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}







// //login



export async function LOGIN(req, res) {
  try {
    const { email, phone_number, pass } = req.body;

    if ((!email && !phone_number) || !pass) {
      return res.status(400).json({ msg: "Email/phone and password required" });
    }

    const query = email ? { email } : { phone_number: normalizePhone(phone_number) };
    const user = await UserSchema.findOne(query);

    if (!user) return res.status(404).json({ msg: "User not exist" });

    // ✅ block login until otp verified
    if (!user.isVerified) {
      return res.status(401).json({ msg: "Please verify OTP first" });
    }

    // ✅ block login if admin blocked
    if (user.isActive === false) {
      return res.status(403).json({ msg: "Account blocked by admin" });
    }

    const success = await bcrypt.compare(pass, user.pass);
    if (!success) return res.status(401).json({ msg: "Incorrect password" });

    const token = sign(
      { id: user._id, role: user.role },
      process.env.JWT_TOKEN,
      { expiresIn: "24h" }
    );

    return res.status(200).json({
      msg: "Login success",
      token,
      role: user.role
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}








//usern password change cheyyanulla option

export async function CHANGE_PASSWORD(req, res) {
  try {
    const user = req.user;
    const { oldpass, newpass, confirmpass } = req.body;

    if (!oldpass || !newpass || !confirmpass) {
      return res.status(400).json({ msg: "All fields are required" });
    }

    if (newpass !== confirmpass) {
      return res.status(400).json({ msg: "New password mismatch" });
    }

    if (newpass.length < 6) {
      return res.status(400).json({ msg: "Password must be at least 6 characters" });
    }

    const dbUser = await UserSchema.findById(user._id);
    if (!dbUser) {
      return res.status(404).json({ msg: "User not found" });
    }

    const match = await bcrypt.compare(oldpass, dbUser.pass);
    if (!match) {
      return res.status(401).json({ msg: "Old password incorrect" });
    }

    const same = await bcrypt.compare(newpass, dbUser.pass);
    if (same) {
      return res.status(400).json({ msg: "New password cannot be same as old password" });
    }

    const hashed = await bcrypt.hash(newpass, 10);

    dbUser.pass = hashed;
    dbUser.passwordChangedAt = new Date(); // 🔥 IMPORTANT
    await dbUser.save();

    return res.status(200).json({
      msg: "Password changed successfully. Please login again."
    });

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}





//add admin details

export async function ADD_ADMIN_DETAILS(req, res) {
  try {
    const user = req.user;

    if (user.role !== "Admin") {
      return res.status(403).json({ msg: "Not a Admin" });
    }

    const exists = await AdminSchema.findOne({ userId: user._id });
    if (exists) {
      return res.status(400).json({ msg: "Admin details already added" });
    }

    const Admin = await AdminSchema.create({
      userId: user._id,
      ...req.body
    });

    res.status(201).json({
      msg: "Admin details added successfully",
      Admin
    });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}






//add voter details









export async function ADD_VOTER_DETAILS(req, res) {
  try {
    const user = req.user;

    if (!user || user.role !== "voter") {
      return res.status(403).json({ msg: "Not a voter" });
    }

    // ✅ details_verified could be boolean true OR string "true"
    const detailsVerified =
      String(req.body.details_verified || "").toLowerCase() === "true";

    // ✅ normalize (trim)
    const aadhaar = req.body.aadhaar_number ? String(req.body.aadhaar_number).trim() : "";
    const epic = req.body.epic_number ? String(req.body.epic_number).trim() : "";

    // ✅ IMPORTANT: if aadhaar/epic provided, check duplicates (even if DB index missing)
    if (aadhaar) {
      const existsAadhaar = await VoterSchema.findOne({
        aadhaar_number: aadhaar,
        userId: { $ne: user._id }, // not same user
      }).lean();

      if (existsAadhaar) {
        return res.status(409).json({ msg: "This Aadhaar number is already used by another voter" });
      }
    }

    if (epic) {
      const existsEpic = await VoterSchema.findOne({
        epic_number: epic,
        userId: { $ne: user._id }, // not same user
      }).lean();

      if (existsEpic) {
        return res.status(409).json({ msg: "This EPIC number is already used by another voter" });
      }
    }

    // ✅ build payload
    const payload = {
      photo: req.body.photo || "", // base64 ok

      date_of_birth: req.body.date_of_birth || "",
      gender: req.body.gender || "",
      age: req.body.age ? Number(req.body.age) : null,
      parent_name: req.body.parent_name || "",
      address: req.body.address || "",

      state: req.body.state || "",
      district: req.body.district || "",
      pin_code: req.body.pin_code ? Number(req.body.pin_code) : null,
      ward: req.body.ward || "",
      assembly_consistency: req.body.assembly_consistency || "",
      lokhasabha_consistency: req.body.lokhasabha_consistency || "",

      // ✅ only set if non-empty (avoid "" issues)
      ...(aadhaar ? { aadhaar_number: aadhaar } : {}),
      ...(epic ? { epic_number: epic } : {}),

      details_verified: detailsVerified,
    };

    // ✅ upsert (create if not exists else update)
    const voter = await VoterSchema.findOneAndUpdate(
      { userId: user._id },
      { $set: { userId: user._id, ...payload } },
      { new: true, upsert: true }
    );

    return res.status(200).json({
      msg: "Voter details saved successfully",
      voterId: voter._id,
      details_verified: voter.details_verified,
    });
  } catch (err) {
    // ✅ handle duplicate errors (if DB unique index exists)
    if (err?.code === 11000) {
      const key = Object.keys(err.keyValue || {})[0] || "";

      if (key === "aadhaar_number") {
        return res.status(409).json({ msg: "This Aadhaar number is already used by another voter" });
      }
      if (key === "epic_number") {
        return res.status(409).json({ msg: "This EPIC number is already used by another voter" });
      }
      return res.status(409).json({ msg: "Duplicate value. Aadhaar/EPIC must be unique." });
    }

    return res.status(500).json({ error: err.message });
  }
}













//voter thande details add cheythath confirmm cheyyan(frontend l details add cheyyanulla option l confirm button l call cheyyenda api)

export async function CONFIRM_VOTER_DETAILS(req, res) {
  try {
    const user = req.user;

    // ✅ role check
    if (user.role !== "voter") {
      return res.status(403).json({ msg: "Not a voter" });
    }

    const voter = await VoterSchema.findOne({ userId: user._id });
    if (!voter) {
      return res.status(404).json({ msg: "Voter details not found" });
    }

    // optional: already confirmed?
    if (voter.details_verified === true) {
      return res.status(200).json({ msg: "Details already confirmed" });
    }

    voter.details_verified = true;
    await voter.save();

    return res.status(200).json({
      msg: "Voter details confirmed",
      details_verified: true
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}












// add officer details


export async function ADD_OFFICER_DETAILS(req, res) {
  try {
    const user = req.user;

    if (user.role !== "polling officer") {
      return res.status(403).json({ msg: "Not a polling officer" });
    }

    const exists = await OfficerSchema.findOne({ userId: user._id });
    if (exists) {
      return res.status(400).json({ msg: "Officer details already added" });
    }

    const { details_verified, ...rest } = req.body;

    const officer = await OfficerSchema.create({
      userId: user._id,
      ...rest,
      details_verified: details_verified === true // confirm => true else false
    });

    return res.status(201).json({
      msg: "Officer details added successfully",
      officerId: officer._id,
      details_verified: officer.details_verified
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}






// polling officerkk thande details add cheythath confirmm cheyyan (frontend l details add cheyyanulla option l confirm button l call cheyyenda api)




export async function CONFIRM_OFFICER_DETAILS(req, res) {
  try {
    const user = req.user;

    if (user.role !== "polling officer") {
      return res.status(403).json({ msg: "Not a polling officer" });
    }

    const officer = await OfficerSchema.findOne({ userId: user._id });
    if (!officer) {
      return res.status(404).json({ msg: "Officer details not found" });
    }

    officer.details_verified = true;
    await officer.save();

    return res.status(200).json({ msg: "Officer details confirmed", details_verified: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}




//get full details

export async function GETDETAILS(req, res) {

  const details = await UserSchema.find()
  res.status(200).send(details)

}

//////////////////////////////////////////////
export async function GETSINGLEDATA(req, res) {
  const { id } = req.params
  UserSchema.findOne({ _id: id }).then((data) => {
    res.status(200).send(data)
  }).catch((error) => {
    res.status(500).send({ error: error })
  })
}








export async function GET_ALL_VOTER_forpollingofficer(req, res) {
  try {
    const user = req.user;

    if (!user || user.role !== "polling officer") {
      return res.status(403).json({ msg: "Not a polling officer" });
    }

    const officer = await OfficerSchema.findOne({ userId: user._id }).select("state");
    if (!officer?.state) {
      return res.status(400).json({ msg: "State not found in officer details" });
    }

    const officerState = String(officer.state).trim().toLowerCase();

    const ongoingElection = await getOngoingElectionForState(officerState);

    const voters = await VoterSchema.find({ state: officerState })
      .select(
        "photo epic_number gender aadhaar_number userId state district ward assembly_consistency lokhasabha_consistency"
      )
      .populate({ path: "userId", select: "name _id" })
      .limit(300);

    // ✅ If no ongoing election: return base with gender + aadhaar_masked also
    if (!ongoingElection) {
      return res.status(200).json({
        ongoingElection: null,
        total: voters.length,
        voters: voters.map((v) => ({
          id: v._id,
          name: v.userId?.name || null,
          photo: v.photo || null,
          gender: v.gender || null,
          epic_masked: maskEpic(v.epic_number),
          aadhaar_masked: maskAadhaar(v.aadhaar_number),
          election_name: null,
          vote_status: null,
        })),
      });
    }

    // ✅ eligible voters based on election rules
    const eligibleVoters = voters.filter((v) => isVoterEligibleForElection(v, ongoingElection));
    const eligibleUserIds = eligibleVoters.map((v) => v.userId?._id).filter(Boolean);

    const onlineVotes = await VoteSchema.find({
      electionId: ongoingElection._id,
      voterUserId: { $in: eligibleUserIds },
    }).select("voterUserId");

    const offlineVotes = await OfflineVoteSchema.find({
      electionId: ongoingElection._id,
      voterUserId: { $in: eligibleUserIds },
    }).select("voterUserId");

    const onlineSet = new Set(onlineVotes.map((x) => String(x.voterUserId)));
    const offlineSet = new Set(offlineVotes.map((x) => String(x.voterUserId)));

    // ✅ FIXED: add gender + aadhaar_masked to base
    const result = voters.map((v) => {
      const base = {
        id: v._id,
        name: v.userId?.name || null,
        photo: v.photo || null,
        gender: v.gender || null,
        epic_masked: maskEpic(v.epic_number),
        aadhaar_masked: maskAadhaar(v.aadhaar_number),
      };

      const eligible = isVoterEligibleForElection(v, ongoingElection);
      if (!eligible) return { ...base, election_name: null, vote_status: null };

      const uid = String(v.userId?._id); // ✅ important
      const hasVoted = onlineSet.has(uid) || offlineSet.has(uid);

      return {
        ...base,
        election_name: ongoingElection.election_name,
        vote_status: hasVoted ? "HAS_VOTED" : "PENDING",
      };
    });

    return res.status(200).json({
      ongoingElection: {
        election_id: ongoingElection._id,
        election_name: ongoingElection.election_name,
        election_type: ongoingElection.election_type,
        status: "ONGOING",
      },
      total: result.length,
      voters: result,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}











//oru poling officer kk selected voter nde details kananulla function


function maskPhone(phone) {
  const p = phone ? String(phone) : "";
  if (p.length < 4) return null;
  // show last 3 digits only
  return "*******" + p.slice(-3);
}

function maskEmail(email) {
  if (!email) return null;
  const [user, domain] = String(email).split("@");
  if (!domain) return null;
  const first = user?.[0] || "";
  return `${first}***@${domain}`;
}

function maskAadhaar(aadhaar) {
  const a = aadhaar ? String(aadhaar) : "";
  if (a.length < 4) return null;
  // show last 4 only
  return "********" + a.slice(-4);
}






export async function GET_SINGLE_VOTER_DETAILS_FOR_OFFICER(req, res) {
  try {
    const user = req.user;
    if (!user || user.role !== "polling officer") {
      return res.status(403).json({ msg: "Not a polling officer" });
    }

    const { id } = req.params;

    const officer = await OfficerSchema.findOne({ userId: user._id }).select("state");
    if (!officer?.state) return res.status(400).json({ msg: "Officer state not found" });

    const officerState = String(officer.state).trim().toLowerCase();

    const voter = await VoterSchema.findById(id)
      .select("photo date_of_birth gender age parent_name address state district pin_code ward assembly_consistency lokhasabha_consistency aadhaar_number epic_number userId")
      .populate({ path: "userId", select: "name _id" });

    if (!voter) return res.status(404).json({ msg: "Voter not found" });

    // ✅ state restriction
    const voterState = String(voter.state || "").trim().toLowerCase();
    if (voterState !== officerState) {
      return res.status(403).json({ msg: "You can view only your state voters" });
    }

    const ongoingElection = await getOngoingElectionForState(officerState);

    let election_name = null;
    let vote_status = null;

    if (ongoingElection && isVoterEligibleForElection(voter, ongoingElection)) {
      const uid = voter.userId?._id;
      if (uid) {
        const online = await VoteSchema.findOne({
          electionId: ongoingElection._id,
          voterUserId: uid,
        }).select("_id");

        const offline = await OfflineVoteSchema.findOne({
          electionId: ongoingElection._id,
          voterUserId: uid,
        }).select("_id");

        election_name = ongoingElection.election_name;
        vote_status = online || offline ? "HAS_VOTED" : "PENDING";
      }
    }

    return res.status(200).json({
      id: voter._id,
      photo: voter.photo || null,
      name: voter.userId?.name || null,

      epic_masked: maskEpic(voter.epic_number),
      aadhaar_masked: maskAadhaar(voter.aadhaar_number),

      gender: voter.gender || null,
      date_of_birth: voter.date_of_birth || null,
      age: voter.age ?? null,

      parent_name: voter.parent_name || null,
      address: voter.address || null,

      state: voter.state || null,
      district: voter.district || null,
      pin_code: voter.pin_code ?? null,
      ward: voter.ward || null,

      assembly_consistency: voter.assembly_consistency || null,
      lokhasabha_consistency: voter.lokhasabha_consistency || null,

      election_name,
      vote_status,

      // ✅ frontend can show mark button only if PENDING
      can_mark_offline_vote: vote_status === "PENDING",
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}














//get all poling officer full details(admin only)

// export async function GET_ALL_OFFICERS(req, res) {
//   try {
//     const officers = await OfficerSchema.find()
//       .select("photo gender age personal_code_number block_name polling_station details_verified createdAt userId _id")
//       .populate({
//         path: "userId",
//         select: "name isVerified _id" // ✅ OTP verified
//       });

//     const result = officers.map((o) => {
//       const otpVerified = o.userId?.isVerified === true;
//       const detailsVerified = o.details_verified === true;

//       return {
//         // ✅ IMPORTANT: for View button
//         id: o._id,
//         photo: o.photo || null,
//         name: o.userId?.name || null,

//         gender: o.gender || null,
//         age: o.age ?? null,

//         personal_code_number: o.personal_code_number || null,
//         block_name: o.block_name || null,
//         polling_station: o.polling_station || null,

//         otp_verified: otpVerified,
//         details_verified: detailsVerified,

//         // ✅ show pending/verified (same as voters logic)
//         status: otpVerified && detailsVerified ? "VERIFIED" : "PENDING",

//         created_at: o.createdAt || null
//       };
//     });

//     return res.status(200).json(result);
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// }










export async function GET_ALL_OFFICERS(req, res) {
  try {
    const officers = await OfficerSchema.find()
      // ✅ include state too if you want state filter + card chip from this API
      .select(
        "photo gender age personal_code_number state block_name polling_station details_verified createdAt userId _id"
      )
      .populate({
        path: "userId",
        // ✅ must include isActive + _id for block/unblock
        select: "name isVerified isActive _id",
      });

    const result = officers.map((o) => {
      const otpVerified = o.userId?.isVerified === true;
      const detailsVerified = o.details_verified === true;

      return {
        // ✅ officer document id (for view button / details api)
        id: o._id,

        // ✅ user id (for block/unblock api)
        userId: o.userId?._id || null,

        // ✅ active status (for card red theme)
        isActive: o.userId?.isActive ?? true,

        photo: o.photo || null,
        name: o.userId?.name || null,

        gender: o.gender || null,
        age: o.age ?? null,

        personal_code_number: o.personal_code_number || null,

        // ✅ state (optional but recommended)
        state: o.state || null,

        block_name: o.block_name || null,
        polling_station: o.polling_station || null,

        otp_verified: otpVerified,
        details_verified: detailsVerified,

        // ✅ show pending/verified
        status: otpVerified && detailsVerified ? "VERIFIED" : "PENDING",

        created_at: o.createdAt || null,
      };
    });

    return res.status(200).json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}












//admin kk select cheyyunna polling officer nde details kanan

export async function GET_SINGLE_OFFICER_DETAILS_FOR_ADMIN(req, res) {
  try {
    const { id } = req.params; // officer document _id

    const officer = await OfficerSchema.findById(id)
      .select(
        "photo date_of_birth gender age personal_code_number block_name polling_station details_verified createdAt updatedAt userId"
      )
      .populate({
        path: "userId",
        select: "name email phone_number isVerified _id"
      });

    if (!officer) {
      return res.status(404).json({ msg: "Officer not found" });
    }


    const maskEmail = (email) => {
      if (!email) return null;
      const [name, domain] = email.split("@");
      if (!domain) return null;

      if (name.length <= 4) {
        return name[0] + "***@" + domain;
      }

      return (
        name.slice(0, 2) +
        "****" +
        name.slice(-2) +
        "@" +
        domain
      );
    };

    // phone mask: 98******10
    const maskPhone = (phone) => {
      if (!phone) return null;
      const str = String(phone);
      if (str.length < 6) return "***";

      return (
        str.slice(0, 2) +
        "******" +
        str.slice(-2)
      );
    };

    const otpVerified = officer.userId?.isVerified === true;
    const detailsVerified = officer.details_verified === true;

    return res.status(200).json({
      id: officer._id,

      // profile
      photo: officer.photo || null,
      name: officer.userId?.name || null,

      // 🔐 masked contact
      email: maskEmail(officer.userId?.email),
      phone_number: maskPhone(officer.userId?.phone_number),

      // verification
      otp_verified: otpVerified,
      details_verified: detailsVerified,
      status: otpVerified && detailsVerified ? "VERIFIED" : "PENDING",

      // officer details
      personal_code_number: officer.personal_code_number || null,
      block_name: officer.block_name || null,
      polling_station: officer.polling_station || null,

      date_of_birth: officer.date_of_birth || null,
      gender: officer.gender || null,
      age: officer.age ?? null,

      created_at: officer.createdAt || null,
      updated_at: officer.updatedAt || null
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}





//get user full details
export async function GET_MY_PROFILE(req, res) {
  try {
    const user = req.user;
    let details = null;

    if (user.role === "voter") {
      details = await VoterSchema.findOne({ userId: user._id });
    }

    if (user.role === "polling officer") {
      details = await OfficerSchema.findOne({ userId: user._id });
    }

    res.json({ user, details });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}



//single voterkk avarude details ariyan


export async function GET_OWN_VOTERDETAILS(req, res) {
  try {
    const user = req.user; // Auth middleware set cheyyunnath (_id, role)

    const voter = await VoterSchema.findOne({ userId: user._id })
      .select(
        "photo date_of_birth phone_number email gender age parent_name address state district pin_code ward assembly_consistency lokhasabha_consistency aadhaar_number epic_number userId _id"
      )
      .populate({
        path: "userId",
        select: "name email phone_number _id"
      });

    if (!voter) {
      return res.status(404).json({ msg: "Voter details not found" });
    }

    // ✅ response reshape (only this voter)
    const result = {
      photo: voter.photo || null,
      name: voter.userId?.name || null,
      phone_number: voter.userId?.phone_number || null,

      email: voter.userId?.email || null,
      gender: voter.gender || null,

      date_of_birth: voter.date_of_birth || null,

      age: voter.age ?? null,



      parent_name: voter.parent_name || null,
      address: voter.address || null,
      state: voter.state || null,

      district: voter.district || null,
      pin_code: voter.pin_code ?? null,
      ward: voter.ward || null,

      assembly_consistency: voter.assembly_consistency || null,
      lokhasabha_consistency: voter.lokhasabha_consistency || null,

      aadhaar_number: voter.aadhaar_number ?? null,
      epic_number: voter.epic_number || null
    };

    return res.status(200).json(result);

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}











//polling officer kk avande own data kananulla querry



export async function GET_OWN_OFFICERDETAILS(req, res) {
  try {
    const user = req.user; // Auth middleware set cheyyunnath (_id, role)

    const officer = await OfficerSchema.findOne({ userId: user._id })
      .select(
        "date_of_birth age phone_number state gender personal_code_number block_name polling_station userId _id"
      )
      .populate({
        path: "userId",
        select: "name email phone_number _id"
      });

    if (!officer) {
      return res.status(404).json({ msg: "Officer details not found" });
    }

    const result = {
      photo: officer.photo || null,
      name: officer.userId?.name || null,
      phone_number: officer.userId?.phone_number || null,

      email: officer.userId?.email || null,


      gender: officer.gender || null,
      date_of_birth: officer.date_of_birth || null,
      age: officer.age || null,

      state: officer.state || null,

      personal_code_number: officer.personal_code_number || null,
      block_name: officer.block_name || null,
      polling_station: officer.polling_station || null
    };

    return res.status(200).json(result);

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}





//Adminkk avande own data kananulla querry

export async function GET_OWN_ADMINDETAILS(req, res) {
  try {
    const user = req.user; // Auth middleware set cheyyunnath (_id, role)

    const Admin = await AdminSchema.findOne({ userId: user._id })
      .select(
        "photo phone_number email  userId _id"
      )
      .populate({
        path: "userId",
        select: "name email phone_number _id"
      });

    if (!Admin) {
      return res.status(404).json({ msg: "Admin details not found" });
    }

    const result = {
      photo: Admin.photo || null,
      name: Admin.userId?.name || null,
      phone_number: Admin.userId?.phone_number || null,

      email: Admin.userId?.email || null,
    };

    return res.status(200).json(result);

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}





//single voter kk aa voter nde profile kanan

export async function GET_OWN_VOTERPROFILE(req, res) {
  try {
    const user = req.user; // Auth middleware set cheyyunnath (_id, role)

    const voter = await VoterSchema.findOne({ userId: user._id })
      .select(
        "photo epic_number userId _id"
      )
      .populate({
        path: "userId",
        select: "name _id"
      });

    if (!voter) {
      return res.status(404).json({ msg: "Voter details not found" });
    }

    // ✅ response reshape (only this voter)
    const result = {
      photo: voter.photo || null,
      name: voter.userId?.name || null,

      epic_number: voter.epic_number || null
    };

    return res.status(200).json(result);

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}







//single polling officer kk aa voter nde profile kanan

export async function GET_OWN_OFFICERPROFILE(req, res) {
  try {
    const user = req.user; // Auth middleware set cheyyunnath (_id, role)

    const officer = await OfficerSchema.findOne({ userId: user._id })
      .select(
        "photo personal_code_number userId _id"
      )
      .populate({
        path: "userId",
        select: "name _id"
      });

    if (!officer) {
      return res.status(404).json({ msg: "Officer details not found" });
    }

    const result = {
      photo: officer.photo || null,

      name: officer.userId?.name || null,
      personal_code_number: officer.personal_code_number || null,
    };

    return res.status(200).json(result);

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}




//admin kk adminde profile kananulla function


export async function GET_OWN_ADMINPROFILE(req, res) {
  try {
    const user = req.user; // Auth middleware set cheyyunnath (_id, role)

    const Admin = await AdminSchema.findOne({ userId: user._id })
      .select(
        "photo userId _id"
      )
      .populate({
        path: "userId",
        select: "name _id"
      });

    if (!Admin) {
      return res.status(404).json({ msg: "Admin details not found" });
    }

    const result = {
      photo: Admin.photo || null,

      name: Admin.userId?.name || null,
    };

    return res.status(200).json(result);

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}


//poling officer kk poling offisernde own details update cheyyan ulla function

// Requesthandler.js


// Requesthandler.js


export async function UPDATE_OWN_POLLING_OFFICER_DETAILS(req, res) {
  try {
    const user = req.user; // Auth middleware -> { _id, role }

    // ✅ only polling officer
    if (user.role !== "polling officer") {
      return res.status(403).json({ msg: "Not a polling officer" });
    }

    // find officer doc for this user
    const officer = await OfficerSchema.findOne({ userId: user._id });
    if (!officer) {
      return res.status(404).json({ msg: "Officer details not found" });
    }

    // ✅ fields from body
    const {
      name, // users collection
      photo,
      date_of_birth,
      gender,
      age,
      block_name,
      polling_station,

      // ❌ not allowed (ignore even if sent)
      phone_number,
      email,
      personal_code_number,
    } = req.body;

    // =========================
    // 1) update name in UserSchema
    // =========================
    if (typeof name === "string" && name.trim()) {
      await UserSchema.updateOne(
        { _id: user._id },
        { $set: { name: name.trim() } }
      );
    }

    // =========================
    // 2) update officer fields (allowed only)
    // =========================
    const updateOfficer = {};

    if (typeof photo === "string") updateOfficer.photo = photo;
    if (date_of_birth) updateOfficer.date_of_birth = date_of_birth;
    if (typeof gender === "string") updateOfficer.gender = gender;
    if (age !== undefined) updateOfficer.age = age;
    if (typeof block_name === "string") updateOfficer.block_name = block_name;
    if (typeof polling_station === "string") updateOfficer.polling_station = polling_station;

    // after building updateOfficer object:
    if (Object.keys(updateOfficer).length > 0) {
      updateOfficer.details_verified = false; // any edit => pending
    }

    // nothing to update?
    if (Object.keys(updateOfficer).length === 0 && !(typeof name === "string" && name.trim())) {
      return res.status(400).json({ msg: "No valid fields to update" });
    }

    if (Object.keys(updateOfficer).length > 0) {
      await OfficerSchema.updateOne(
        { userId: user._id },
        { $set: updateOfficer }
      );
    }

    // return updated merged result
    const updatedOfficer = await OfficerSchema.findOne({ userId: user._id }).populate({
      path: "userId",
      select: "name email phone_number _id",
    });

    return res.status(200).json({
      msg: "Polling officer details updated"
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}






//oru returning officer kk thande personal details update cheyyan

export async function UPDATE_OWN_RETURNING_OFFICER_DETAILS(req, res) {
  try {
    const user = req.user; // Auth middleware -> { _id, role }

    // ✅ only polling officer
    if (user.role !== "returning officer") {
      return res.status(403).json({ msg: "Not a returning officer" });
    }

    // find officer doc for this user
    const rofficer = await ReturningOfficerSchema.findOne({ userId: user._id });
    if (!rofficer) {
      return res.status(404).json({ msg: "returning Officer details not found" });
    }

    // ✅ fields from body
    const {
      name, // users collection
      photo,
      date_of_birth,
      gender,
      age,


      // ❌ not allowed (ignore even if sent)
      phone_number,
      state,
      email,
      personal_code_number,
    } = req.body;

    // =========================
    // 1) update name in UserSchema
    // =========================
    if (typeof name === "string" && name.trim()) {
      await UserSchema.updateOne(
        { _id: user._id },
        { $set: { name: name.trim() } }
      );
    }

    // =========================
    // 2) update officer fields (allowed only)
    // =========================
    const rupdateOfficer = {};

    if (typeof photo === "string") rupdateOfficer.photo = photo;
    if (date_of_birth) rupdateOfficer.date_of_birth = date_of_birth;
    if (typeof gender === "string") rupdateOfficer.gender = gender;
    if (age !== undefined) rupdateOfficer.age = age;


    // after building rupdateOfficer object:
    if (Object.keys(rupdateOfficer).length > 0) {
      rupdateOfficer.details_verified = false; // any edit => pending
    }

    // nothing to update?
    if (Object.keys(rupdateOfficer).length === 0 && !(typeof name === "string" && name.trim())) {
      return res.status(400).json({ msg: "No valid fields to update" });
    }

    if (Object.keys(rupdateOfficer).length > 0) {
      await ReturningOfficerSchema.updateOne(
        { userId: user._id },
        { $set: rupdateOfficer }
      );
    }

    // return updated merged result
    const rupdatedOfficer = await ReturningOfficerSchema.findOne({ userId: user._id }).populate({
      path: "userId",
      select: "name email phone_number _id",
    });

    return res.status(200).json({
      msg: "returning officer details updated"
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}



















//oru voter kk thande own details update cheyyanulla function


export async function UPDATE_OWN_VOTER_DETAILS(req, res) {
  try {
    const user = req.user;

    if (user.role !== "voter") {
      return res.status(403).json({ msg: "Not a voter" });
    }

    const voter = await VoterSchema.findOne({ userId: user._id });
    if (!voter) {
      return res.status(404).json({ msg: "Voter details not found" });
    }

    const { name, gender, date_of_birth, age, parent_name, address } = req.body;

    // update name in users collection
    if (typeof name === "string" && name.trim()) {
      await UserSchema.updateOne(
        { _id: user._id },
        { $set: { name: name.trim() } }
      );
    }

    // update voter fields
    const updateVoter = {};
    if (gender !== undefined) updateVoter.gender = gender;
    if (date_of_birth !== undefined) updateVoter.date_of_birth = date_of_birth;
    if (age !== undefined) updateVoter.age = age;
    if (parent_name !== undefined) updateVoter.parent_name = parent_name;
    if (address !== undefined) updateVoter.address = address;

    // ✅ if any voter field updated => pending
    if (Object.keys(updateVoter).length > 0) {
      updateVoter.details_verified = false;
    }

    // nothing to update?
    if (Object.keys(updateVoter).length === 0 && !(typeof name === "string" && name.trim())) {
      return res.status(400).json({ msg: "No valid fields to update" });
    }

    if (Object.keys(updateVoter).length > 0) {
      await VoterSchema.updateOne(
        { userId: user._id },
        { $set: updateVoter }
      );
    }

    return res.status(200).json({ msg: "Voter details updated" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}





//adminr kk thande own details update cheyyanulla function


export async function UPDATE_OWN_ADMIN_DETAILS(req, res) {
  try {
    const user = req.user; // middleware sets { _id, role }

    // ✅ only admin
    if (!user || user.role !== "Admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    // ✅ admin details doc fetch
    const adminDetails = await AdminSchema.findOne({ userId: user._id });
    if (!adminDetails) {
      return res.status(404).json({ msg: "Admin details not found" });
    }

    const { name, photo } = req.body;

    // =========================
    // 1) update name in UserSchema
    // =========================
    if (typeof name === "string" && name.trim()) {
      await UserSchema.updateOne(
        { _id: user._id },
        { $set: { name: name.trim() } }
      );
    }

    // =========================
    // 2) update admin fields in AdminSchema (photo only)
    // =========================
    const updateAdmin = {};

    if (typeof photo === "string") updateAdmin.photo = photo;

    // nothing to update?
    if (Object.keys(updateAdmin).length === 0 && !(typeof name === "string" && name.trim())) {
      return res.status(400).json({ msg: "No valid fields to update" });
    }

    if (Object.keys(updateAdmin).length > 0) {
      await AdminSchema.updateOne(
        { userId: user._id },
        { $set: updateAdmin }
      );
    }

    return res.status(200).json({ msg: "Admin details updated" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}






//voter kk epic number aadhaar number thudangiya karyangal edit cheyyan admin kk request ayakkanulla function



export async function VOTER_SEND_EDIT_REQUEST(req, res) {
  try {
    const user = req.user;
    const { requested_fields, reason } = req.body;

    if (!requested_fields || !reason) {
      return res.status(400).json({ msg: "Fields and reason required" });
    }

    const existing = await EditRequestSchema.findOne({
      userId: user._id,
      status: "PENDING"
    });

    if (existing) {
      return res.status(400).json({ msg: "Edit request already pending" });
    }

    const request = await EditRequestSchema.create({
      userId: user._id,
      role: "voter",
      requested_fields,
      reason
    });

    // ✅ notify admins
    await notifyAllAdmins({
      type: "EDIT_REQUEST_CREATED",
      title: "New Edit Request (Voter)",
      message: `${user?.name || "Voter"} sent an edit request.`,
      meta: {
        requestId: request._id,
        redirect: {
          path: "/admin/edit-requests",
          screen: "EDIT_REQUESTS",
          open: "edit_request_details",
          focusField: "requested_fields",
          highlight: ["requested_fields", "reason"],
        },
      },
    });

    return res.status(201).json({
      msg: "Edit request sent to admin",
      requestId: request._id
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}










//adminkk voters aycha edit requests kananulla function

// export async function ADMIN_GET_ALL_EDIT_REQUESTS_BY_USER(req, res) {
//   try {
//     const requests = await EditRequestSchema.find()
//       .select("userId role reason status createdAt") // ✅ only required fields
//       .populate({
//         path: "userId",
//         select: "name _id"
//       })
//       .sort({ createdAt: -1 });

//     const result = requests.map((r) => ({
//       request_id: r._id,
//       user_name: r.userId?.name || null,
//       role: r.role,
//       reason: r.reason,
//       status: r.status,
//       created_at: r.createdAt
//     }));

//     return res.status(200).json(result);
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// }





export async function ADMIN_GET_ALL_EDIT_REQUESTS_BY_USER(req, res) {
  try {
    // ✅ only admin (recommended)
    const admin = req.user;
    if (!admin || String(admin.role).toLowerCase() !== "admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const status = String(req.query.status || "").trim().toUpperCase(); // PENDING/APPROVED/REJECTED
    const onlyPending = String(req.query.onlyPending || "").trim().toLowerCase() === "true";
    const q = String(req.query.q || "").trim(); // username search

    // ✅ build query for EditRequestSchema
    const filter = {};

    if (onlyPending) {
      filter.status = "PENDING";
    } else if (status && ["PENDING", "APPROVED", "REJECTED"].includes(status)) {
      filter.status = status;
    }

    // ✅ Query DB
    const requests = await EditRequestSchema.find(filter)
      .select("userId role reason status createdAt requested_fields") // you can keep minimal or include requested_fields
      .populate({
        path: "userId",
        select: "name _id",
      })
      .sort({ createdAt: -1 })
      .lean();

    // ✅ search by username (after populate)
    let finalList = requests;
    if (q) {
      const qLower = q.toLowerCase();
      finalList = requests.filter((r) =>
        String(r?.userId?.name || "").toLowerCase().includes(qLower)
      );
    }

    const result = finalList.map((r) => ({
      request_id: r._id,
      user_name: r.userId?.name || null,
      role: r.role,
      reason: r.reason,
      status: r.status,
      created_at: r.createdAt,
    }));

    return res.status(200).json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}



//adminkk selected voternde mathram full edit request kananulla function


export async function ADMIN_VIEW_SINGLE_EDIT_REQUEST_BY_VOTER(req, res) {
  try {
    const { id } = req.params; // requestId

    const request = await EditRequestSchema.findById(id)
      .populate({
        path: "userId",
        select: "name role _id"
      });

    if (!request) {
      return res.status(404).json({ msg: "Request not found" });
    }

    return res.status(200).json({
      request_id: request._id,
      user_name: request.userId?.name || null,
      role: request.role,

      reason: request.reason,
      requested_fields: request.requested_fields, // 👈 edit cheyyenda fields

      status: request.status,
      created_at: request.createdAt
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}





//adminkk request approve or reject cheyyanum approve cheythal details automatic aayi edit aavanum




export async function ADMIN_DECIDE_EDIT_REQUEST_BY_VOTER(req, res) {
  try {
    const admin = req.user;
    const role = String(admin?.role || "").toLowerCase();

    if (!admin || role !== "admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const { id } = req.params; // requestId
    const { approve, remarks } = req.body;

    const request = await EditRequestSchema.findById(id);
    if (!request) return res.status(404).json({ msg: "Request not found" });

    if (request.status !== "PENDING") {
      return res.status(400).json({ msg: "Already processed" });
    }

    // ✅ role safety
    if (String(request.role).toLowerCase() !== "voter") {
      return res.status(400).json({ msg: "This request is not for voter" });
    }

    const keys = Object.keys(request.requested_fields || {});
    if (keys.length === 0) {
      return res.status(400).json({ msg: "No requested fields found" });
    }

    // ✅ approve
    if (approve) {
      // ✅ old doc before update (for changedFields)
      const oldDoc = await VoterSchema.findOne({ userId: request.userId }).lean();

      // ✅ apply edit (set details_verified false so voter must confirm)
      await VoterSchema.updateOne(
        { userId: request.userId },
        { $set: { ...request.requested_fields, details_verified: false } }
      );

      const changedFields = keys.map((k) => ({
        field: k,
        oldValue: oldDoc?.[k],
        newValue: request.requested_fields?.[k],
      }));

      request.status = "APPROVED";
      request.adminRemarks = remarks || "";
      request.reviewedBy = admin._id;
      request.reviewedAt = new Date();

      // ✅ NEW: save changedFields into request document
      request.changedFields = changedFields;

      await request.save();

      // ✅ notification
      await createNotification({
        userId: request.userId,
        type: "EDIT_REQUEST_APPROVED",
        title: "Edit Request Approved",
        message: `Admin approved your edit request. Updated: ${keys.join(", ")}`,
        meta: {
          requestId: request._id,
          changedFields,
          redirect: {
            open: "profile_readonly",
            highlight: keys,
            path: "/voter/dashboard",
          },
        },
      });

      return res.status(200).json({
        msg: "Request approved and details updated",
        changedFields,
      });
    }

    // ✅ reject
    request.status = "REJECTED";
    request.adminRemarks = remarks || "";
    request.reviewedBy = admin._id;
    request.reviewedAt = new Date();

    // ✅ NEW: reject => no changes
    request.changedFields = [];

    await request.save();

    await createNotification({
      userId: request.userId,
      type: "EDIT_REQUEST_REJECTED",
      title: "Edit Request Rejected",
      message: `Admin rejected your edit request. Remarks: ${remarks || "No remarks"}`,
      meta: {
        requestId: request._id,
        changedFields: [],
        redirect: {
          open: "profile_readonly",
          highlight: keys,
          path: "/voter/dashboard",
        },
      },
    });

    return res.status(200).json({ msg: "Request rejected" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}









export async function GET_VOTER_ADMIN_UPDATE_STATUS(req, res) {
  try {
    const voter = await VoterSchema.findOne({ userId: req.user._id }).select("details_verified");

    // if verified => no need
    if (voter?.details_verified !== false) {
      return res.json({ needs_confirmation: false, changedFields: [] });
    }

    // latest approved request for this voter
    const lastApproved = await EditRequestSchema.findOne({
      userId: req.user._id,
      role: "voter",
      status: "APPROVED",
    })
      .sort({ reviewedAt: -1, updatedAt: -1, createdAt: -1 })
      .lean();

    const changedFields = Array.isArray(lastApproved?.changedFields)
      ? lastApproved.changedFields
      : [];

    return res.json({
      needs_confirmation: true,
      changedFields,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}










const UPLOAD_DIR = path.join(process.cwd(), "uploads", "edit_requests");

// ensure folder exists
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, UPLOAD_DIR);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname || "");
    const safeExt = ext || ".jpg";
    const name = `edit_${req.user?._id}_${Date.now()}_${Math.round(Math.random() * 1e9)}${safeExt}`;
    cb(null, name);
  },
});

// allow only images/pdf (change if needed)
function fileFilter(req, file, cb) {
  const ok =
    file.mimetype.startsWith("image/") ||
    file.mimetype === "application/pdf";

  if (!ok) return cb(new Error("Only images or PDF allowed"), false);
  cb(null, true);
}

export const uploadEditProofs = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // ✅ 5MB each file
    files: 10,                 // ✅ max 10 proofs
  },
}).array("proofs", 10); // ✅ frontend should send files in key "proofs"









export async function POLLING_OFFICER_SEND_EDIT_REQUEST(req, res) {
  try {
    const user = req.user;
    const { requested_fields, reason } = req.body;

    if (!requested_fields || !reason) {
      return res.status(400).json({ msg: "Fields and reason required" });
    }

    const existing = await EditRequestSchema.findOne({
      userId: user._id,
      status: "PENDING"
    });

    if (existing) {
      return res.status(400).json({ msg: "Edit request already pending" });
    }

    const request = await EditRequestSchema.create({
      userId: user._id,
      role: "polling officer",
      requested_fields,
      reason
    });

    await notifyAllAdmins({
      type: "EDIT_REQUEST_CREATED",
      title: "New Edit Request (Polling Officer)",
      message: `${user?.name || "Officer"} sent an edit request.`,
      meta: {
        requestId: request._id,
        officerUserId: user._id,
        redirect: {
          path: "/admin/edit-requests",
          screen: "EDIT_REQUESTS",
          open: "edit_request_details",
          focusField: "requested_fields",
          highlight: ["requested_fields", "reason"],
        },
      },
    });

    return res.status(201).json({
      msg: "Edit request sent to admin",
      requestId: request._id
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}













//returning officer kk returning officer id,designation ,department enniva update or edit cheyyan adminkk request aykkanulla function



export async function RETURNING_OFFICER_SEND_EDIT_REQUEST(req, res) {
  try {
    const user = req.user;
    const { requested_fields, reason } = req.body;

    if (!requested_fields || !reason) {
      return res.status(400).json({ msg: "Fields and reason required" });
    }

    const existing = await EditRequestSchema.findOne({
      userId: user._id,
      status: "PENDING"
    });

    if (existing) {
      return res.status(400).json({ msg: "Edit request already pending" });
    }

    const request = await EditRequestSchema.create({
      userId: user._id,
      role: "returning officer",
      requested_fields,
      reason
    });

    await notifyAllAdmins({
      type: "EDIT_REQUEST_CREATED",
      title: "New Edit Request (Returning Officer)",
      message: `${user?.name || "RO"} sent an edit request.`,
      meta: {
        requestId: request._id,
        roUserId: user._id,
        redirect: {
          path: "/admin/edit-requests",
          screen: "EDIT_REQUESTS",
          open: "edit_request_details",
          focusField: "requested_fields",
          highlight: ["requested_fields", "reason"],
        },
      },
    });

    return res.status(201).json({
      msg: "Edit request sent to admin",
      requestId: request._id
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}









//adminkk selected returning officernde mathram full edit request kananulla function


export async function ADMIN_VIEW_SINGLE_EDIT_REQUEST_BY_RETURNING_OFFICER(req, res) {
  try {
    const { id } = req.params; // requestId

    const request = await EditRequestSchema.findById(id)
      .populate({
        path: "userId",
        select: "name role _id"
      });

    if (!request) {
      return res.status(404).json({ msg: "Request not found" });
    }

    return res.status(200).json({
      request_id: request._id,
      user_name: request.userId?.name || null,
      role: request.role,

      reason: request.reason,
      requested_fields: request.requested_fields, // 👈 edit cheyyenda fields

      status: request.status,
      created_at: request.createdAt
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}









//adminkk selected polling officernde mathram full edit request kananulla function


export async function ADMIN_VIEW_SINGLE_EDIT_REQUEST_BY_POLLING_OFFICER(req, res) {
  try {
    const { id } = req.params; // requestId

    const request = await EditRequestSchema.findById(id)
      .populate({
        path: "userId",
        select: "name role _id"
      });

    if (!request) {
      return res.status(404).json({ msg: "Request not found" });
    }

    return res.status(200).json({
      request_id: request._id,
      user_name: request.userId?.name || null,
      role: request.role,

      reason: request.reason,
      requested_fields: request.requested_fields, // 👈 edit cheyyenda fields

      status: request.status,
      created_at: request.createdAt
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}







//adminkk request approve or reject cheyyanum approve cheythal details automatic aayi edit aavanum


export async function ADMIN_DECIDE_EDIT_REQUEST_BY_POLLING_OFFICER(req, res) {
  try {
    const admin = req.user;
    const role = String(admin?.role || "").toLowerCase();
    if (!admin || role !== "admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const { id } = req.params;
    const { approve, remarks } = req.body;

    const request = await EditRequestSchema.findById(id);
    if (!request) return res.status(404).json({ msg: "Request not found" });

    if (request.status !== "PENDING") {
      return res.status(400).json({ msg: "Already processed" });
    }

    if (String(request.role).toLowerCase() !== "polling officer") {
      return res.status(400).json({ msg: "This request is not for polling officer" });
    }

    if (approve) {
      const oldDoc = await OfficerSchema.findOne({ userId: request.userId }).lean();

      await OfficerSchema.updateOne(
        { userId: request.userId },
        { $set: { ...request.requested_fields, details_verified: false } }
      );

      const keys = Object.keys(request.requested_fields || {});
      const changedFields = keys.map((k) => ({
        field: k,
        oldValue: oldDoc?.[k],
        newValue: request.requested_fields?.[k],
      }));

      request.status = "APPROVED";
      request.adminRemarks = remarks || "";
      request.reviewedBy = admin._id;
      request.reviewedAt = new Date();
      await request.save();

      await createNotification({
        userId: request.userId,
        type: "EDIT_REQUEST_APPROVED",
        title: "Edit Request Approved",
        message: `Admin approved your edit request. Updated: ${keys.join(", ")}`,
        meta: {
          requestId: request._id,
          changedFields,
          redirect: {
            open: "officer_profile_readonly", // ✅ IMPORTANT
            highlight: keys,                  // ✅ highlight ids
            path: "/officer/dashboard",       // fallback
          },
        },
      });

      return res.status(200).json({
        msg: "Request approved and details updated",
        changedFields,
      });
    } else {
      request.status = "REJECTED";
      request.adminRemarks = remarks || "";
      request.reviewedBy = admin._id;
      request.reviewedAt = new Date();
      await request.save();

      await createNotification({
        userId: request.userId,
        type: "EDIT_REQUEST_REJECTED",
        title: "Edit Request Rejected",
        message: `Admin rejected your edit request. Remarks: ${remarks || "No remarks"}`,
        meta: {
          requestId: request._id,
          redirect: {
            path: "/officer/dashboard", // ✅ click -> dashboard
            open: "",
            highlight: [],
          },
        },
      });

      return res.status(200).json({ msg: "Request rejected" });
    }
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
































//adminkk oru returning officer nde request kananum approve or reject cheyyanum ulla api



export async function ADMIN_DECIDE_EDIT_REQUEST_BY_RETURNING_OFFICER(req, res) {
  try {
    const admin = req.user;
    const role = String(admin?.role || "").toLowerCase();
    if (!admin || role !== "admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const { id } = req.params; // requestId
    const { approve, remarks } = req.body;

    const request = await EditRequestSchema.findById(id);
    if (!request) return res.status(404).json({ msg: "Request not found" });

    if (request.status !== "PENDING") {
      return res.status(400).json({ msg: "Already processed" });
    }

    if (String(request.role).toLowerCase() !== "returning officer") {
      return res.status(400).json({ msg: "This request is not for returning officer" });
    }

    if (approve) {
      const oldDoc = await ReturningOfficerSchema.findOne({ userId: request.userId }).lean();

      await ReturningOfficerSchema.updateOne(
        { userId: request.userId },
        { $set: { ...request.requested_fields, details_verified: false } }
      );

      const keys = Object.keys(request.requested_fields || {});
      const changedFields = keys.map((k) => ({
        field: k,
        oldValue: oldDoc?.[k],
        newValue: request.requested_fields?.[k],
      }));

      request.status = "APPROVED";
      request.adminRemarks = remarks || "";
      request.reviewedBy = admin._id;
      request.reviewedAt = new Date();

      await request.save();
       await createNotification({
        userId: request.userId,
        type: "EDIT_REQUEST_APPROVED",
        title: "Edit Request Approved",
        message: `Admin approved your edit request. Updated: ${keys.join(", ")}`,
        meta: {
          requestId: request._id,
          changedFields, // ✅ [{field,oldValue,newValue}]
          redirect: {
            open: "profile_readonly", // ✅ modal open
            highlight: keys,          // ✅ highlight ids
            path: "/ro/dashboard", // optional fallback
          },
        },
      });

      return res.status(200).json({
        msg: "Request approved and details updated",
        changedFields,
      });
    } else {
      request.status = "REJECTED";
      request.adminRemarks = remarks || "";
      request.reviewedBy = admin._id;
      request.reviewedAt = new Date();
      await request.save();

      await createNotification({
        userId: request.userId,
        type: "EDIT_REQUEST_REJECTED",
        title: "Edit Request Rejected",
        message: `Admin rejected your edit request. Remarks: ${remarks || "No remarks"}`,
        meta: {
          requestId: request._id,
          redirect: {
            screen: "EDIT_REQUEST_DETAIL",
            path: `/edit-requests/${request._id}`,
            focusField: null,
          },
        },
      });

      return res.status(200).json({ msg: "Request rejected" });
    }
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}









// admin edit cheythal returning officer kk notification chellanulla function

export async function GET_RETURNING_OFFICER_ADMIN_UPDATE_STATUS(req, res) {
  try {
    const ro = await ReturningOfficerSchema.findOne({ userId: req.user._id })
      .select("details_verified");

    return res.json({
      needs_confirmation: ro?.details_verified === false
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}



// admin edit cheythal polling officer kk notification chellanulla function

export async function GET_POLLING_OFFICER_ADMIN_UPDATE_STATUS(req, res) {
  try {
    const voter = await OfficerSchema.findOne({ userId: req.user._id })
      .select("details_verified");

    return res.json({
      needs_confirmation: voter?.details_verified === false
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}




//adminkk oru voterne add cheyyan        add voter first step       admin only

export async function ADD_VOTER_BY_ADMIN_REGISTER(req, res) {
  try {
    const { name, email, phone_number, pass, cpass, role } = req.body;

    if (!name || !pass || !cpass || !role) {
      return res.status(400).json({ msg: "name, pass, cpass, role are required" });
    }

    if (!email && !phone_number) {
      return res.status(400).json({ msg: "Email or phone number is required" });
    }

    if (pass !== cpass) {
      return res.status(400).json({ msg: "Password mismatch" });
    }

    const phone = phone_number ? normalizePhone(phone_number) : null;

    // ✅ find existing user by email OR phone
    const existing = await UserSchema.findOne({
      $or: [
        ...(email ? [{ email }] : []),
        ...(phone ? [{ phone_number: phone }] : []),
      ],
    });

    const otp = makeOtp();
    const otpExpires = Date.now() + 5 * 60 * 1000;
    const hashed = await bcrypt.hash(pass, 10);

    // ✅ if exists and not verified -> resend OTP
    if (existing && existing.isVerified === false) {
      existing.otp = otp;
      existing.otpExpires = otpExpires;
      existing.pass = hashed;
      existing.role = role;

      await existing.save();

      if (existing.email) await sendOtpMail(existing.email, otp);
      else await sendOtpSms(existing.phone_number, otp);

      return res.status(200).json({ msg: "OTP resent", userId: existing._id });
    }

    // ✅ if already verified
    if (existing && existing.isVerified === true) {
      return res.status(409).json({ msg: "User already exists, please login" });
    }

    // ✅ create payload without null fields
    const userData = {
      name,
      pass: hashed,
      role,
      otp,
      otpExpires,
      isVerified: false,
      ...(email ? { email } : {}),
      ...(phone ? { phone_number: phone } : {}),
    };

    const user = await UserSchema.create(userData);

    if (email) await sendOtpMail(email, otp);
    else await sendOtpSms(phone, otp);

    return res.status(200).json({ msg: "OTP sent", userId: user._id });
  } catch (err) {
    console.log("REGISTER error:", err.message);
    return res.status(500).json({ error: err.message });
  }
}


//admin send otp for voter   add voter 2nd step      admin only

export async function ADMIN_VERIFY_OTP_FOR_ADD_VOTER(req, res) {
  try {
    const { email, phone_number, otp } = req.body;

    if ((!email && !phone_number) || !otp) {
      return res.status(400).json({ msg: "Email/phone and OTP required" });
    }

    const query = email ? { email } : { phone_number: normalizePhone(phone_number) };
    const user = await UserSchema.findOne(query);

    if (!user) return res.status(404).json({ msg: "User not found" });

    if (!user.otp || user.otp !== otp || user.otpExpires < Date.now()) {
      return res.status(400).json({ msg: "Invalid or expired OTP" });
    }

    user.isVerified = true;
    user.otp = null;
    user.otpExpires = null;
    await user.save();

    return res.status(200).json({ msg: "OTP verified successfully" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}


//adminkk oru polling officer ne add cheyyan         first step       admin only

export async function ADD_POLLING_OFFICER_BY_ADMIN_REGISTER(req, res) {
  try {
    const { name, email, phone_number, pass, cpass, role } = req.body;

    if (!name || !pass || !cpass || !role) {
      return res.status(400).json({ msg: "name, pass, cpass, role are required" });
    }

    if (!email && !phone_number) {
      return res.status(400).json({ msg: "Email or phone number is required" });
    }

    if (pass !== cpass) {
      return res.status(400).json({ msg: "Password mismatch" });
    }

    const phone = phone_number ? normalizePhone(phone_number) : null;

    // ✅ find existing user by email OR phone
    const existing = await UserSchema.findOne({
      $or: [
        ...(email ? [{ email }] : []),
        ...(phone ? [{ phone_number: phone }] : []),
      ],
    });

    const otp = makeOtp();
    const otpExpires = Date.now() + 5 * 60 * 1000;
    const hashed = await bcrypt.hash(pass, 10);

    // ✅ if exists and not verified -> resend OTP
    if (existing && existing.isVerified === false) {
      existing.otp = otp;
      existing.otpExpires = otpExpires;
      existing.pass = hashed;
      existing.role = role;

      await existing.save();

      if (existing.email) await sendOtpMail(existing.email, otp);
      else await sendOtpSms(existing.phone_number, otp);

      return res.status(200).json({ msg: "OTP resent", userId: existing._id });
    }

    // ✅ if already verified
    if (existing && existing.isVerified === true) {
      return res.status(409).json({ msg: "User already exists, please login" });
    }

    // ✅ create payload without null fields
    const userData = {
      name,
      pass: hashed,
      role,
      otp,
      otpExpires,
      isVerified: false,
      ...(email ? { email } : {}),
      ...(phone ? { phone_number: phone } : {}),
    };

    const user = await UserSchema.create(userData);

    if (email) await sendOtpMail(email, otp);
    else await sendOtpSms(phone, otp);

    return res.status(200).json({ msg: "OTP sent", userId: user._id });
  } catch (err) {
    console.log("REGISTER error:", err.message);
    return res.status(500).json({ error: err.message });
  }
}





//admin send otp for voter   add voter 2nd step      admin only

export async function ADMIN_VERIFY_OTP_FOR_ADD_POLLING_OFFICER(req, res) {
  try {
    const { email, phone_number, otp } = req.body;

    if ((!email && !phone_number) || !otp) {
      return res.status(400).json({ msg: "Email/phone and OTP required" });
    }

    const query = email ? { email } : { phone_number: normalizePhone(phone_number) };
    const user = await UserSchema.findOne(query);

    if (!user) return res.status(404).json({ msg: "User not found" });

    if (!user.otp || user.otp !== otp || user.otpExpires < Date.now()) {
      return res.status(400).json({ msg: "Invalid or expired OTP" });
    }

    user.isVerified = true;
    user.otp = null;
    user.otpExpires = null;
    await user.save();

    return res.status(200).json({ msg: "OTP verified successfully" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}








//adminkk oru userne block cheyyan




export async function ADMIN_BLOCK_USER(req, res) {
  try {
    const admin = req.user;

    // ✅ admin check (normalize)
    const adminRole = String(admin?.role || "").toLowerCase().trim();
    if (!admin || adminRole !== "admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const { id } = req.params; // userId to block
    const { reason } = req.body;

    const user = await UserSchema.findById(id).select("_id role isActive");
    if (!user) return res.status(404).json({ msg: "User not found" });

    // prevent blocking self
    if (String(user._id) === String(admin._id)) {
      return res.status(400).json({ msg: "Admin cannot block self" });
    }

    if (user.isActive === false) {
      return res.status(400).json({ msg: "User already blocked" });
    }

    // ✅ block user
    user.isActive = false;
    user.blockedAt = new Date();
    user.blockedBy = admin._id;
    user.blockReason = reason || "";
    await user.save();

    // ✅ role-based redirect (VERY IMPORTANT)
    const role = String(user.role || "").toLowerCase().trim();
    const roleHome =
      role === "voter"
        ? "/voter/dashboard"
        : role === "polling officer"
        ? "/officer/dashboard"
        : role === "returning officer"
        ? "/ro/dashboard"
        : role === "admin"
        ? "/admin/dashboard"
        : "/"; // fallback

    // ✅ notification to blocked user
    await createNotification({
      userId: user._id,
      type: "USER_BLOCKED",
      title: "Account Blocked",
      message: `Your account has been blocked. Reason: ${user.blockReason || "Not specified"}`,
      meta: {
        redirect: {
          path: roleHome,            // ✅ correct dashboard based on role
          open: "account_status",    // frontend toast/modal
          highlight: [],
        },
      },
    });

    return res.status(200).json({
      msg: "User blocked",
      userId: user._id,
      role: user.role,
      isActive: user.isActive,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}











//adminkk oru userne unblock cheyyan


export async function ADMIN_UNBLOCK_USER(req, res) {
  try {
    const admin = req.user;

    // ✅ admin check (normalize)
    const adminRole = String(admin?.role || "").toLowerCase().trim();
    if (!admin || adminRole !== "admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const { id } = req.params; // userId to unblock

    const user = await UserSchema.findById(id).select("_id role isActive");
    if (!user) return res.status(404).json({ msg: "User not found" });

    // prevent unblocking self (optional)
    if (String(user._id) === String(admin._id)) {
      return res.status(400).json({ msg: "Admin cannot unblock self" });
    }

    if (user.isActive !== false) {
      return res.status(400).json({ msg: "User is already active" });
    }

    // ✅ unblock
    user.isActive = true;
    user.blockedAt = null;
    user.blockedBy = null;
    user.blockReason = "";
    await user.save();

    // ✅ role-based redirect
    const role = String(user.role || "").toLowerCase().trim();
    const roleHome =
      role === "voter"
        ? "/voter/dashboard"
        : role === "polling officer"
        ? "/officer/dashboard"
        : role === "returning officer"
        ? "/ro/dashboard"
        : role === "admin"
        ? "/admin/dashboard"
        : "/";

    await createNotification({
      userId: user._id,
      type: "USER_UNBLOCKED",
      title: "Account Unblocked",
      message: "Your account has been unblocked by admin. You can login and continue using the service.",
      meta: {
        redirect: {
          path: roleHome,            // ✅ go to their own portal
          open: "account_status",
          highlight: [],
        },
      },
    });

    return res.status(200).json({
      msg: "User unblocked",
      userId: user._id,
      role: user.role,
      isActive: user.isActive,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}




//adminkk oru returning officere invite cheyyan






function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}




// ✅ Admin invites RO for a specific election
export async function ADMIN_INVITE_RETURNING_OFFICER(req, res) {
  try {
    const admin = req.user;
    if (!admin || admin.role !== "Admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const {
      name,
      email,
      electionId,
      invitedLocation,

      // assignment context
      state,
      approves_for, // ASSEMBLY / LOKSABHA

      // optional
      assembly_constituency_name,
      loksabha_constituency_name,
      ward
    } = req.body;

    if (!name || !email || !electionId || !invitedLocation || !state || !approves_for) {
      return res.status(400).json({ msg: "name, email, electionId, invitedLocation, state, approves_for are required" });
    }

    // election must exist
    const election = await ElectionSchema.findById(electionId).select("_id election_name election_type state year");
    if (!election) return res.status(404).json({ msg: "Election not found" });

    // ✅ create or reuse user
    let user = await UserSchema.findOne({ email });

    // if user exists but role mismatch, block invite
    if (user && user.role !== "returning officer") {
      return res.status(409).json({ msg: "Email already used by another role" });
    }

    // if new user: create with temp password + invite token
    const tempPassword = crypto.randomBytes(6).toString("hex"); // 12 chars
    const inviteToken = crypto.randomBytes(32).toString("hex");
    const inviteTokenHash = hashToken(inviteToken);
    const inviteTokenExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    if (!user) {
      const hashedPass = await bcrypt.hash(tempPassword, 10);

      user = await UserSchema.create({
        name,
        email,
        pass: hashedPass,
        role: "returning officer",
        isVerified: true,
        isActive: true,
        inviteTokenHash,
        inviteTokenExpires,
      });
    } else {
      // existing RO user: refresh invite token (and ensure active)
      user.inviteTokenHash = inviteTokenHash;
      user.inviteTokenExpires = inviteTokenExpires;
      user.isActive = user.isActive !== false; // keep true
      await user.save();
    }

    // ✅ expire old ACTIVE assignments (optional but recommended)
    await ReturningOfficerAssignment.updateMany(
      { roUserId: user._id, status: "ACTIVE" },
      { $set: { status: "EXPIRED" } }
    );

    // ✅ create new assignment
    const assignment = await ReturningOfficerAssignment.create({
      roUserId: user._id,
      electionId: election._id,

      state: String(state).trim().toLowerCase(),
      approves_for,

      invitedLocation: String(invitedLocation).trim(),

      assembly_constituency_name: assembly_constituency_name || "",
      loksabha_constituency_name: loksabha_constituency_name || "",
      ward: ward || "",

      invitedBy: admin._id,
      status: "ACTIVE",
    });

    const inviteLink = `${process.env.FRONTEND_URL}/ro-invite?token=${inviteToken}`;

    // ✅ send mail (customize your mail template)
    await sendInviteMail(
      email,
      inviteLink,
      tempPassword,
      election.election_name,
      invitedLocation
    );

    return res.status(201).json({
      msg: "RO invited successfully",
      roUserId: user._id,
      assignmentId: assignment._id,
      electionId: election._id,
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ msg: "Duplicate assignment (same RO + same election)", key: err.keyValue });
    }
    return res.status(500).json({ error: err.message });
  }
}










export async function VERIFY_RO_INVITE_AND_LOGIN(req, res) {
  try {
    const { token } = req.body;
    if (!token) return res.status(400).json({ msg: "Token required" });

    const tokenHash = hashToken(token);

    const user = await UserSchema.findOne({
      inviteTokenHash: tokenHash,
      inviteTokenExpires: { $gt: new Date() },
      role: "returning officer",
    });

    if (!user) return res.status(400).json({ msg: "Invalid or expired invite link" });

    if (user.isActive === false) {
      return res.status(403).json({ msg: "Account blocked by admin" });
    }

    // ✅ get active assignment
    const assignment = await ReturningOfficerAssignment.findOne({
      roUserId: user._id,
      status: "ACTIVE",
    }).populate({
      path: "electionId",
      select: "election_name election_type state year start_date end_date start_time end_time",
    });

    const jwtToken = sign(
      { id: user._id, role: user.role },
      process.env.JWT_TOKEN,
      { expiresIn: "24h" }
    );

    // one-time use token clear
    user.inviteTokenHash = null;
    user.inviteTokenExpires = null;
    await user.save();

    // profile exists?
    const details = await ReturningOfficerSchema.findOne({ userId: user._id }).select(
      "_id details_verified"
    );

    // ✅ RO name (fallback to email)
    const roName = String(user.name || "").trim() || user.email || "Returning Officer";

    // ✅ ✅ ADMIN NOTIFICATION (RO name included)
    try {
      await notifyAllAdmins({
        type: "RO_INVITE_LOGIN",
        title: "RO Invite Login",
        message: `${roName} logged in using invite link.`,
        meta: {
          roUserId: user._id,
          electionId: assignment?.electionId?._id || null,
          redirect: {
            path: "/admin/returning-officers", // change if your UI route differs
            screen: "RETURNING_OFFICERS",
            open: "ro_profile",
            focusField: "email",
            highlight: ["email", "name"],
          },
        },
      });
    } catch (nErr) {
      console.log("Admin notification failed:", nErr?.message);
    }

    return res.status(200).json({
      msg: "Invite verified. Login success.",
      token: jwtToken,
      role: user.role,
      name: user.name,
      email: user.email,

      details_exists: !!details,
      details_verified: details?.details_verified === true,

      active_assignment: assignment
        ? {
            assignmentId: assignment._id,
            invitedLocation: assignment.invitedLocation,
            state: assignment.state,
            approves_for: assignment.approves_for,
            election: assignment.electionId, // populated
          }
        : null,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}







export async function ADD_RETURNING_OFFICER_DETAILS(req, res) {
  try {
    const user = req.user;
    if (!user || user.role !== "returning officer") {
      return res.status(403).json({ msg: "Not a returning officer" });
    }

    const exists = await ReturningOfficerSchema.findOne({ userId: user._id });
    if (exists) return res.status(400).json({ msg: "RO profile already added" });

    const {
      returning_officer_id,
      designation,
      department,
      photo,
      gender,
      date_of_birth,
      age,
    } = req.body;

    if (!returning_officer_id || !designation || !gender || !date_of_birth || age === undefined) {
      return res.status(400).json({ msg: "Required fields missing" });
    }

    const details = await ReturningOfficerSchema.create({
      userId: user._id,
      returning_officer_id,
      designation,
      department: department || "",
      photo: photo || "",
      gender,
      date_of_birth,
      age: Number(age),
      details_verified: false,
      createdBy: null,
    });

    return res.status(201).json({
      msg: "RO details created",
      detailsId: details._id,
      details_verified: details.details_verified,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}











//ro kk details confirm cheyyanulla function      ro details nalkiyathin shesham nirbandhamayum ee api call cheyyanam

export async function CONFIRM_RETURNING_OFFICER_DETAILS(req, res) {
  try {
    const user = req.user;

    if (user.role !== "returning officer") {
      return res.status(403).json({ msg: "Not a returning officer" });
    }

    const ro = await ReturningOfficerSchema.findOne({ userId: user._id });
    if (!ro) return res.status(404).json({ msg: "Details not found" });

    if (ro.details_verified === true) {
      return res.status(200).json({ msg: "Details already confirmed" });
    }

    ro.details_verified = true;
    await ro.save();

    return res.status(200).json({ msg: "Details confirmed", details_verified: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}






export async function GET_OWN_RETURNING_OFFICER_DETAILS(req, res) {
  try {
    const user = req.user;
    if (!user || user.role !== "returning officer") {
      return res.status(403).json({ msg: "Not a returning officer" });
    }

    const profile = await ReturningOfficerSchema.findOne({ userId: user._id })
      .populate({ path: "userId", select: "name email phone_number -_id" });

    return res.status(200).json({ profile: profile || null });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}






export async function RO_GET_ACTIVE_ASSIGNMENT(req, res) {
  try {
    const user = req.user;
    if (!user || user.role !== "returning officer") {
      return res.status(403).json({ msg: "Not a returning officer" });
    }

    const assignment = await ReturningOfficerAssignment.findOne({
      roUserId: user._id,
      status: "ACTIVE",
    }).populate({ path: "electionId", select: "election_name election_type state year start_date end_date start_time end_time" });

    return res.status(200).json({ active_assignment: assignment || null });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}






//adminkk ella returning officer neyum avre assign cheytha ellection detailsum kanan

// export async function ADMIN_GET_ALL_RETURNING_OFFICERS(req, res) {
//   try {
//     const admin = req.user;
//     if (!admin || admin.role !== "Admin") {
//       return res.status(403).json({ msg: "Not an admin" });
//     }

//     // 1) RO profiles
//     const ros = await ReturningOfficerSchema.find()
//       .select("returning_officer_id designation photo details_verified createdAt userId")
//       .populate({
//         path: "userId",
//         // ✅ DO NOT remove _id (we need it)
//         select: "name isVerified isActive"
//       })
//       .sort({ createdAt: -1 });

//     // ✅ ONLY ObjectIds
//     const roUserIds = ros
//       .map((r) => r.userId?._id)
//       .filter(Boolean);

//     // 2) ACTIVE assignments + election details
//     const assignments = await ReturningOfficerAssignment.find({
//       roUserId: { $in: roUserIds },
//       status: "ACTIVE",
//     })
//       .select("roUserId invitedLocation approves_for state electionId createdAt")
//       .populate({
//         path: "electionId",
//         select: "election_name election_type state year start_date end_date start_time end_time",
//       });

//     const assignmentMap = new Map(
//       assignments.map((a) => [String(a.roUserId), a])
//     );

//     // 3) response
//     const result = ros.map((r) => {
//       const otpVerified = r.userId?.isVerified === true;
//       const isActive = r.userId?.isActive !== false;
//       const detailsVerified = r.details_verified === true;

//       const a = assignmentMap.get(String(r.userId?._id)) || null;

//       return {
//         id: r._id,
//         photo: r.photo || null,
//         name: r.userId?.name || null,
//         returning_officer_id: r.returning_officer_id || null,
//         designation: r.designation || null,

//         otp_verified: otpVerified,
//         isActive,
//         details_verified: detailsVerified,
//         status: otpVerified && isActive && detailsVerified ? "ACTIVE" : "PENDING/BLOCKED",
//         created_at: r.createdAt || null,

//         active_assignment: a
//           ? {
//             assignmentId: a._id,
//             invitedLocation: a.invitedLocation || null,
//             state: a.state || null,
//             approves_for: a.approves_for || null,
//             election: a.electionId
//               ? {
//                 id: a.electionId._id,
//                 election_name: a.electionId.election_name,
//                 election_type: a.electionId.election_type,
//                 state: a.electionId.state,
//                 year: a.electionId.year,
//                 start_date: a.electionId.start_date,
//                 end_date: a.electionId.end_date,
//                 start_time: a.electionId.start_time,
//                 end_time: a.electionId.end_time,
//               }
//               : null,
//           }
//           : null,
//       };
//     });

//     return res.status(200).json(result);
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// }

















// export async function ADMIN_GET_ALL_RETURNING_OFFICERS(req, res) {
//   try {
//     const admin = req.user;
//     if (!admin || admin.role !== "Admin") {
//       return res.status(403).json({ msg: "Not an admin" });
//     }

//     // 1) RO profiles
//     const ros = await ReturningOfficerSchema.find()
//       .select("returning_officer_id designation photo details_verified createdAt userId")
//       .populate({
//         path: "userId",
//         // ✅ DO NOT remove _id (we need it)
//         select: "name isVerified isActive",
//       })
//       .sort({ createdAt: -1 });

//     // ✅ ONLY ObjectIds (User IDs)
//     const roUserIds = ros
//       .map((r) => r.userId?._id)
//       .filter(Boolean);

//     // 2) ACTIVE assignments + election details
//     const assignments = await ReturningOfficerAssignment.find({
//       roUserId: { $in: roUserIds },
//       status: "ACTIVE",
//     })
//       .select("roUserId invitedLocation approves_for state electionId createdAt")
//       .populate({
//         path: "electionId",
//         select: "election_name election_type state year start_date end_date start_time end_time",
//       });

//     const assignmentMap = new Map(
//       assignments.map((a) => [String(a.roUserId), a])
//     );

//     // 3) response
//     const result = ros.map((r) => {
//       const otpVerified = r.userId?.isVerified === true;

//       // ✅ IMPORTANT:
//       // If isActive is explicitly false => blocked
//       // If missing/true => active
//       const isActive = r.userId?.isActive !== false;

//       const detailsVerified = r.details_verified === true;

//       const a = assignmentMap.get(String(r.userId?._id)) || null;

//       const computedStatus =
//         otpVerified && isActive && detailsVerified ? "ACTIVE" : "PENDING/BLOCKED";

//       return {
//         // ✅ RO profile id (sometimes useful)
//         id: r._id,

//         // ✅ THIS is what frontend should use for Block/Unblock
//         // because isActive lives in User collection
//         user_id: r.userId?._id || null,

//         photo: r.photo || null,
//         name: r.userId?.name || null,
//         returning_officer_id: r.returning_officer_id || null,
//         designation: r.designation || null,

//         otp_verified: otpVerified,
//         isActive,
//         isBlocked: !isActive, // ✅ frontend convenience
//         details_verified: detailsVerified,

//         status: computedStatus,
//         created_at: r.createdAt || null,

//         active_assignment: a
//           ? {
//               assignmentId: a._id,
//               invitedLocation: a.invitedLocation || null,
//               state: a.state || null,
//               approves_for: a.approves_for || null,
//               election: a.electionId
//                 ? {
//                     id: a.electionId._id,
//                     election_name: a.electionId.election_name,
//                     election_type: a.electionId.election_type,
//                     state: a.electionId.state,
//                     year: a.electionId.year,
//                     start_date: a.electionId.start_date,
//                     end_date: a.electionId.end_date,
//                     start_time: a.electionId.start_time,
//                     end_time: a.electionId.end_time,
//                   }
//                 : null,
//             }
//           : null,
//       };
//     });

//     return res.status(200).json(result);
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// }










export async function ADMIN_GET_ALL_RETURNING_OFFICERS(req, res) {
  try {
    const admin = req.user;
    if (!admin || admin.role !== "Admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    // 1) RO profiles
    const ros = await ReturningOfficerSchema.find()
      .select("returning_officer_id designation photo details_verified createdAt userId")
      .populate({
        path: "userId",
        // ✅ DO NOT remove _id (we need it)
        select: "name isVerified isActive",
      })
      .sort({ createdAt: -1 });

    // ✅ ONLY ObjectIds (User IDs)
    const roUserIds = ros.map((r) => r.userId?._id).filter(Boolean);

    // 2) ACTIVE assignments + election details
    const assignments = await ReturningOfficerAssignment.find({
      roUserId: { $in: roUserIds },
      status: "ACTIVE",
    })
      .select("roUserId invitedLocation approves_for state electionId createdAt")
      .populate({
        path: "electionId",
        select: "election_name election_type state year start_date end_date start_time end_time",
      });

    const assignmentMap = new Map(assignments.map((a) => [String(a.roUserId), a]));

    // 3) response
    const result = ros.map((r) => {
      const otpVerified = r.userId?.isVerified === true;

      // ✅ IMPORTANT:
      // If isActive is explicitly false => blocked
      // If missing/true => active
      const isActive = r.userId?.isActive !== false;

      const detailsVerified = r.details_verified === true;

      const a = assignmentMap.get(String(r.userId?._id)) || null;

      const computedStatus =
        otpVerified && isActive && detailsVerified ? "ACTIVE" : "PENDING/BLOCKED";

      return {
        // ✅ RO profile id (ReturningOfficerSchema document _id)
        id: r._id,

        // ✅ FIX: frontend expects "userId" (not user_id)
        // This is the User collection _id (used for block/unblock)
        userId: r.userId?._id || null,

        photo: r.photo || null,
        name: r.userId?.name || null,
        returning_officer_id: r.returning_officer_id || null,
        designation: r.designation || null,

        otp_verified: otpVerified,
        isActive,
        details_verified: detailsVerified,
        status: computedStatus,
        created_at: r.createdAt || null,

        active_assignment: a
          ? {
              assignmentId: a._id,
              invitedLocation: a.invitedLocation || null,
              state: a.state || null,
              approves_for: a.approves_for || null,
              election: a.electionId
                ? {
                    id: a.electionId._id,
                    election_name: a.electionId.election_name,
                    election_type: a.electionId.election_type,
                    state: a.electionId.state,
                    year: a.electionId.year,
                    start_date: a.electionId.start_date,
                    end_date: a.electionId.end_date,
                    start_time: a.electionId.start_time,
                    end_time: a.electionId.end_time,
                  }
                : null,
            }
          : null,
      };
    });

    return res.status(200).json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
















//returning officer kk oru single ro yude details kanan




// export async function ADMIN_GET_SINGLE_RETURNING_OFFICER_DETAILS(req, res) {
//   try {
//     const admin = req.user;
//     if (!admin || admin.role !== "Admin") {
//       return res.status(403).json({ msg: "Not an admin" });
//     }

//     const { id } = req.params; // ReturningOfficers document _id

//     const roProfile = await ReturningOfficerSchema.findById(id)
//       .select(
//         "returning_officer_id designation department photo gender date_of_birth age details_verified createdAt updatedAt userId"
//       )
//       .populate({
//         path: "userId",
//         // ✅ keep _id (don’t do -_id)
//         select: "name email phone_number isVerified isActive role",
//       });

//     if (!roProfile) {
//       return res.status(404).json({ msg: "Returning officer not found" });
//     }

//     // ✅ Active assignment + election details
//     const activeAssignment = await ReturningOfficerAssignment.findOne({
//       roUserId: roProfile.userId?._id,
//       status: "ACTIVE",
//     })
//       .select(
//         "invitedLocation approves_for state assembly_constituency_name loksabha_constituency_name ward electionId createdAt updatedAt status"
//       )
//       .populate({
//         path: "electionId",
//         select: "election_name election_type state year start_date end_date start_time end_time",
//       });

//     const otpVerified = roProfile.userId?.isVerified === true;
//     const isActive = roProfile.userId?.isActive !== false;
//     const detailsVerified = roProfile.details_verified === true;

//     return res.status(200).json({
//       id: roProfile._id,

//       // user/basic
//       name: roProfile.userId?.name || null,
//       email: roProfile.userId?.email || null,
//       phone_number: roProfile.userId?.phone_number || null,

//       otp_verified: otpVerified,
//       isActive,
//       details_verified: detailsVerified,
//       status: otpVerified && isActive && detailsVerified ? "ACTIVE" : "PENDING/BLOCKED",

//       // profile details
//       returning_officer_id: roProfile.returning_officer_id || null,
//       designation: roProfile.designation || null,
//       department: roProfile.department || null,

//       photo: roProfile.photo || null,
//       gender: roProfile.gender || null,
//       date_of_birth: roProfile.date_of_birth || null,
//       age: roProfile.age ?? null,

//       created_at: roProfile.createdAt || null,
//       updated_at: roProfile.updatedAt || null,

//       // ✅ assignment + election
//       active_assignment: activeAssignment
//         ? {
//           assignmentId: activeAssignment._id,
//           status: activeAssignment.status,
//           invitedLocation: activeAssignment.invitedLocation || null,
//           state: activeAssignment.state || null,
//           approves_for: activeAssignment.approves_for || null,
//           assembly_constituency_name: activeAssignment.assembly_constituency_name || null,
//           loksabha_constituency_name: activeAssignment.loksabha_constituency_name || null,
//           ward: activeAssignment.ward || null,

//           election: activeAssignment.electionId
//             ? {
//               id: activeAssignment.electionId._id,
//               election_name: activeAssignment.electionId.election_name,
//               election_type: activeAssignment.electionId.election_type,
//               state: activeAssignment.electionId.state,
//               year: activeAssignment.electionId.year,
//               start_date: activeAssignment.electionId.start_date,
//               end_date: activeAssignment.electionId.end_date,
//               start_time: activeAssignment.electionId.start_time,
//               end_time: activeAssignment.electionId.end_time,
//             }
//             : null,

//           created_at: activeAssignment.createdAt || null,
//           updated_at: activeAssignment.updatedAt || null,
//         }
//         : null,
//     });
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// }







// export async function ADMIN_GET_SINGLE_RETURNING_OFFICER_DETAILS(req, res) {
//   try {
//     const admin = req.user;
//     if (!admin || admin.role !== "Admin") {
//       return res.status(403).json({ msg: "Not an admin" });
//     }

//     const { id } = req.params; // ReturningOfficers document _id

//     const roProfile = await ReturningOfficerSchema.findById(id)
//       .select(
//         "returning_officer_id designation department photo gender date_of_birth age details_verified createdAt updatedAt userId"
//       )
//       .populate({
//         path: "userId",
//         // ✅ keep _id (don’t do -_id)
//         select: "name email phone_number isVerified isActive role",
//       });

//     if (!roProfile) {
//       return res.status(404).json({ msg: "Returning officer not found" });
//     }

//     // ✅ Active assignment + election details
//     const activeAssignment = await ReturningOfficerAssignment.findOne({
//       roUserId: roProfile.userId?._id,
//       status: "ACTIVE",
//     })
//       .select(
//         "invitedLocation approves_for state assembly_constituency_name loksabha_constituency_name ward electionId createdAt updatedAt status"
//       )
//       .populate({
//         path: "electionId",
//         select: "election_name election_type state year start_date end_date start_time end_time",
//       });

//     const otpVerified = roProfile.userId?.isVerified === true;
//     const isActive = roProfile.userId?.isActive !== false;
//     const detailsVerified = roProfile.details_verified === true;

//     return res.status(200).json({
//       id: roProfile._id,

//       // ✅ IMPORTANT: block/unblock button work cheyyan (User collection _id)
//       userId: roProfile.userId?._id || null,

//       // user/basic
//       name: roProfile.userId?.name || null,
//       email: roProfile.userId?.email || null,
//       phone_number: roProfile.userId?.phone_number || null,

//       otp_verified: otpVerified,
//       isActive,
//       details_verified: detailsVerified,
//       status: otpVerified && isActive && detailsVerified ? "ACTIVE" : "PENDING/BLOCKED",

//       // profile details
//       returning_officer_id: roProfile.returning_officer_id || null,
//       designation: roProfile.designation || null,
//       department: roProfile.department || null,

//       photo: roProfile.photo || null,
//       gender: roProfile.gender || null,
//       date_of_birth: roProfile.date_of_birth || null,
//       age: roProfile.age ?? null,

//       created_at: roProfile.createdAt || null,
//       updated_at: roProfile.updatedAt || null,

//       // ✅ assignment + election
//       active_assignment: activeAssignment
//         ? {
//             assignmentId: activeAssignment._id,
//             status: activeAssignment.status,
//             invitedLocation: activeAssignment.invitedLocation || null,
//             state: activeAssignment.state || null,
//             approves_for: activeAssignment.approves_for || null,
//             assembly_constituency_name: activeAssignment.assembly_constituency_name || null,
//             loksabha_constituency_name: activeAssignment.loksabha_constituency_name || null,
//             ward: activeAssignment.ward || null,

//             election: activeAssignment.electionId
//               ? {
//                   id: activeAssignment.electionId._id,
//                   election_name: activeAssignment.electionId.election_name,
//                   election_type: activeAssignment.electionId.election_type,
//                   state: activeAssignment.electionId.state,
//                   year: activeAssignment.electionId.year,
//                   start_date: activeAssignment.electionId.start_date,
//                   end_date: activeAssignment.electionId.end_date,
//                   start_time: activeAssignment.electionId.start_time,
//                   end_time: activeAssignment.electionId.end_time,
//                 }
//               : null,

//             created_at: activeAssignment.createdAt || null,
//             updated_at: activeAssignment.updatedAt || null,
//           }
//         : null,
//     });
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// }










export async function ADMIN_GET_SINGLE_RETURNING_OFFICER_DETAILS(req, res) {
  try {
    const admin = req.user;
    if (!admin || admin.role !== "Admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const { id } = req.params; // ReturningOfficers document _id

    const roProfile = await ReturningOfficerSchema.findById(id)
      .select(
        "returning_officer_id designation department photo gender date_of_birth age details_verified createdAt updatedAt userId"
      )
      .populate({
        path: "userId",
        // ✅ keep _id (don’t do -_id)
        select: "name email phone_number isVerified isActive role",
      });

    if (!roProfile) {
      return res.status(404).json({ msg: "Returning officer not found" });
    }

    // ✅ Active assignment + election details
    const activeAssignment = await ReturningOfficerAssignment.findOne({
      roUserId: roProfile.userId?._id,
      status: "ACTIVE",
    })
      .select(
        "invitedLocation approves_for state assembly_constituency_name loksabha_constituency_name ward electionId createdAt updatedAt status"
      )
      .populate({
        path: "electionId",
        select: "election_name election_type state year start_date end_date start_time end_time",
      });

    const otpVerified = roProfile.userId?.isVerified === true;
    const isActive = roProfile.userId?.isActive !== false;
    const detailsVerified = roProfile.details_verified === true;

    return res.status(200).json({
      id: roProfile._id,

      // ✅ Keep consistent: userId (User collection _id)
      userId: roProfile.userId?._id || null,

      // user/basic
      name: roProfile.userId?.name || null,
      email: roProfile.userId?.email || null,
      phone_number: roProfile.userId?.phone_number || null,

      otp_verified: otpVerified,
      isActive,
      details_verified: detailsVerified,
      status: otpVerified && isActive && detailsVerified ? "ACTIVE" : "PENDING/BLOCKED",

      // profile details
      returning_officer_id: roProfile.returning_officer_id || null,
      designation: roProfile.designation || null,
      department: roProfile.department || null,

      photo: roProfile.photo || null,
      gender: roProfile.gender || null,
      date_of_birth: roProfile.date_of_birth || null,
      age: roProfile.age ?? null,

      created_at: roProfile.createdAt || null,
      updated_at: roProfile.updatedAt || null,

      // ✅ assignment + election
      active_assignment: activeAssignment
        ? {
            assignmentId: activeAssignment._id,
            status: activeAssignment.status,
            invitedLocation: activeAssignment.invitedLocation || null,
            state: activeAssignment.state || null,
            approves_for: activeAssignment.approves_for || null,
            assembly_constituency_name: activeAssignment.assembly_constituency_name || null,
            loksabha_constituency_name: activeAssignment.loksabha_constituency_name || null,
            ward: activeAssignment.ward || null,

            election: activeAssignment.electionId
              ? {
                  id: activeAssignment.electionId._id,
                  election_name: activeAssignment.electionId.election_name,
                  election_type: activeAssignment.electionId.election_type,
                  state: activeAssignment.electionId.state,
                  year: activeAssignment.electionId.year,
                  start_date: activeAssignment.electionId.start_date,
                  end_date: activeAssignment.electionId.end_date,
                  start_time: activeAssignment.electionId.start_time,
                  end_time: activeAssignment.electionId.end_time,
                }
              : null,

            created_at: activeAssignment.createdAt || null,
            updated_at: activeAssignment.updatedAt || null,
          }
        : null,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}











//oru returning officer kk thande profile kanan

export async function GET_OWN_RETURNING_OFFICER_PROFILE(req, res) {
  try {
    const user = req.user; // Auth middleware set cheyyunnath (_id, role)

    const returningofficer = await ReturningOfficerSchema.findOne({ userId: user._id })
      .select(
        "photo returning_officer_id userId -_id"
      )
      .populate({
        path: "userId",
        select: "name -_id"
      });

    if (!returningofficer) {
      return res.status(404).json({ msg: "returning officer details not found" });
    }

    // ✅ response reshape (only this voter)
    const result = {
      photo: returningofficer.photo || null,
      name: returningofficer.userId?.name || null,

      returning_officer_id: returningofficer.returning_officer_id || null
    };

    return res.status(200).json(result);

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}




























// ✅ bulk notify voters + officers in a state
export async function notifyAllUsersInState({ state, type, title, message, meta }) {
  const st = norm(state);
  if (!st) return { voters: 0, officers: 0, total: 0 };

  const [voters, officers] = await Promise.all([
    VoterSchema.find({ state: { $regex: `^${st}$`, $options: "i" } }).select("userId").lean(),
    OfficerSchema.find({ state: { $regex: `^${st}$`, $options: "i" } }).select("userId").lean(),
  ]);

  const voterUserIds = voters.map((v) => v.userId).filter(Boolean);
  const officerUserIds = officers.map((o) => o.userId).filter(Boolean);

  // de-duplicate if any overlap (rare)
  const all = [...voterUserIds, ...officerUserIds].map(String);
  const uniq = [...new Set(all)];

  if (!uniq.length) return { voters: voterUserIds.length, officers: officerUserIds.length, total: 0 };

  const docs = uniq.map((uid) => ({
    userId: uid,
    type,
    title,
    message,
    meta: meta || {},
    isRead: false,
    readAt: null,
  }));

  await NotificationSchema.insertMany(docs, { ordered: false });

  return { voters: voterUserIds.length, officers: officerUserIds.length, total: docs.length };
}

/**
 * ✅ ONGOING notification (idempotent per user+election)
 * - same election ongoing notification repeated avoid ചെയ്യാൻ findOne check
 */
export async function ensureOngoingNotificationForUser({ userId, election }) {
  if (!userId || !election?._id) return;

  const exists = await NotificationSchema.findOne({
    userId,
    type: "ELECTION_ONGOING",
    "meta.electionId": election._id,
  }).select("_id");

  if (exists) return;

  await NotificationSchema.create({
    userId,
    type: "ELECTION_ONGOING",
    title: "Election Ongoing",
    message: `${election.election_name} is now ongoing.`,
    meta: {
      electionId: election._id,
      redirect: { path: "", open: "", highlight: [] }, // frontend already dashboard-only
    },
  });
}
























// export async function notifyAllUsersInState({
//   state,
//   type,
//   title,
//   message,
//   meta,
// }) {
//   try {

//     const st = norm(state);

//     if (!st) {
//       return { voters: 0, officers: 0, total: 0 };
//     }

//     /* ================= GET VOTERS + OFFICERS ================= */

//     const [voters, officers] = await Promise.all([

//       VoterSchema.find({
//         state: { $regex: `^${st}$`, $options: "i" }
//       })
//         .select("userId")
//         .lean(),

//       OfficerSchema.find({
//         state: { $regex: `^${st}$`, $options: "i" }
//       })
//         .select("userId")
//         .lean(),

//     ]);

//     const voterUserIds = voters.map((v) => v.userId).filter(Boolean);
//     const officerUserIds = officers.map((o) => o.userId).filter(Boolean);

//     /* ================= MERGE IDS ================= */

//     const allIds = [...voterUserIds, ...officerUserIds].map((id) =>
//       String(id)
//     );

//     const uniqueIds = [...new Set(allIds)];

//     if (!uniqueIds.length) {
//       return {
//         voters: voterUserIds.length,
//         officers: officerUserIds.length,
//         total: 0,
//       };
//     }

//     /* ================= REMOVE ADMINS ================= */

//     const users = await UserSchema.find({
//       _id: { $in: uniqueIds },
//       role: { $ne: "admin" }   // 🚫 ADMIN REMOVED
//     })
//       .select("_id")
//       .lean();

//     const filteredUserIds = users.map((u) => String(u._id));

//     if (!filteredUserIds.length) {
//       return {
//         voters: voterUserIds.length,
//         officers: officerUserIds.length,
//         total: 0,
//       };
//     }

//     /* ================= CREATE NOTIFICATIONS ================= */

//     const docs = filteredUserIds.map((uid) => ({
//       userId: uid,
//       type,
//       title,
//       message,
//       meta: meta || {},
//       isRead: false,
//       readAt: null,
//       createdAt: new Date(),
//     }));

//     await NotificationSchema.insertMany(docs, { ordered: false });

//     return {
//       voters: voterUserIds.length,
//       officers: officerUserIds.length,
//       total: docs.length,
//     };

//   } catch (err) {

//     console.error("notifyAllUsersInState error:", err.message);

//     return { voters: 0, officers: 0, total: 0 };

//   }
// }

















const ALLOWED_ELECTION_TYPES = ["ASSEMBLY_ELECTION", "LOKSABHA_ELECTION"];

function isValidHHMM(t) {
  return typeof t === "string" && /^([01]\d|2[0-3]):([0-5]\d)$/.test(t);
}











export async function ADD_ELECTION(req, res) {
  try {
    const user = req.user;

    // ✅ Admin only (normalize)
    const role = String(user?.role || "").trim().toLowerCase();
    if (!user || role !== "admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const {
      election_name,
      election_type,
      state,
      year,
      start_date,
      end_date,
      start_time,
      end_time,
    } = req.body;

    if (
      !election_name ||
      !election_type ||
      !state ||
      year === undefined ||
      !start_date ||
      !end_date ||
      !start_time ||
      !end_time
    ) {
      return res.status(400).json({ msg: "All fields are required" });
    }

    // ... your validation same ...

    const startD = new Date(start_date);
    const endD = new Date(end_date);

    const election = await ElectionSchema.create({
      election_name: String(election_name).trim(),
      election_type,
      state: String(state).trim().toLowerCase(),
      year: Number(year),
      start_date: startD,
      end_date: endD,
      start_time,
      end_time,
      createdBy: user._id,
    });

    // ✅ Notify all voters + polling officers in that state
    await notifyAllUsersInState({
      state: election.state,
      type: "ELECTION_CREATED",
      title: "New Election Added",
      message: `${election.election_name} has been added in your state.`,
      meta: {
        electionId: election._id,
        redirect: {
          open: "",
          highlight: [],
          path: "", // click -> your TopNav => dashboard anyway
        },
      },
    });

    return res.status(201).json({
      msg: "Election created successfully",
      election,
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ msg: "Duplicate key error (remove old unique index)", key: err.keyValue });
    }
    return res.status(500).json({ error: err.message });
  }
}













// export async function ADD_ELECTION(req, res) {
//   try {
//     const user = req.user;

//     /* ================= ADMIN CHECK ================= */

//     const role = String(user?.role || "").trim().toLowerCase();

//     if (!user || role !== "admin") {
//       return res.status(403).json({ msg: "Not an admin" });
//     }

//     /* ================= BODY DATA ================= */

//     const {
//       election_name,
//       election_type,
//       state,
//       year,
//       start_date,
//       end_date,
//       start_time,
//       end_time,
//     } = req.body;

//     if (
//       !election_name ||
//       !election_type ||
//       !state ||
//       year === undefined ||
//       !start_date ||
//       !end_date ||
//       !start_time ||
//       !end_time
//     ) {
//       return res.status(400).json({ msg: "All fields are required" });
//     }

//     /* ================= DATE ================= */

//     const startD = new Date(start_date);
//     const endD = new Date(end_date);

//     /* ================= CREATE ELECTION ================= */

//     const election = await ElectionSchema.create({
//       election_name: String(election_name).trim(),
//       election_type,
//       state: String(state).trim().toLowerCase(),
//       year: Number(year),
//       start_date: startD,
//       end_date: endD,
//       start_time,
//       end_time,
//       createdBy: user._id,
//     });

//     /* =======================================================
//        SEND NOTIFICATION (EXCLUDE ADMIN)
//     ======================================================= */

//     await notifyAllUsersInState({
//       state: election.state,

//       /* 🚫 ADMIN EXCLUDED */
//       excludeRoles: ["admin"],

//       type: "ELECTION_CREATED",

//       title: "New Election Added",

//       message: `${election.election_name} has been added in your state.`,

//       meta: {
//         electionId: election._id,

//         redirect: {
//           open: "",
//           highlight: [],
//           path: "",
//         },
//       },
//     });

//     /* ================= RESPONSE ================= */

//     return res.status(201).json({
//       msg: "Election created successfully",
//       election,
//     });

//   } catch (err) {

//     if (err?.code === 11000) {
//       return res.status(409).json({
//         msg: "Duplicate key error (remove old unique index)",
//         key: err.keyValue,
//       });
//     }

//     return res.status(500).json({
//       error: err.message,
//     });

//   }
// }




















export async function GET_ALL_ELECTION_FOR_ADMIN(req, res) {
  try {
    const user = req.user;

    if (!user || user.role !== "Admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const { status } = req.query;
    // status can be: UPCOMING | ONGOING | COMPLETED | PAUSED | ALL

    const elections = await ElectionSchema.find().sort({ createdAt: -1 });

    let result = elections.map((e) => {
      const st = CALCULATEELECTIONSTATUS(e);
      return {
        ...e.toObject(),
        status: st,
      };
    });

    // ✅ filter if status provided
    if (status && status !== "ALL") {
      const s = String(status).trim().toUpperCase();
      result = result.filter((e) => e.status === s);
    }

    return res.status(200).json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}





//voter kk varan ippol nadkkunna ellection kanan



export async function GET_ONGOING_ELECTIONS_FOR_VOTER(req, res) {
  try {
    const user = req.user;
    if (!user || String(user.role || "").toLowerCase() !== "voter") {
      return res.status(403).json({ msg: "Not a voter" });
    }

    const voter = await VoterSchema.findOne({ userId: user._id }).select("state");
    if (!voter?.state) {
      return res.status(400).json({ msg: "State not found in voter details" });
    }

    const cleanState = String(voter.state).trim().toLowerCase();

    const elections = await ElectionSchema.find({ state: cleanState }).sort({ createdAt: -1 });

    const ongoing = elections
      .map((e) => ({ ...e.toObject(), status: CALCULATEELECTIONSTATUS(e) }))
      .filter((e) => e.status === "ONGOING");

    // ✅ create ONGOING notification (idempotent) for each ongoing election
    for (const e of ongoing) {
      await ensureOngoingNotificationForUser({ userId: user._id, election: e });
    }

    return res.status(200).json(ongoing);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}















//voter kk ini varan povunna elections upcoming elections kanan

export async function GET_UPCOMING_ELECTIONS_FOR_VOTER(req, res) {
  try {
    const user = req.user;

    // ✅ only voter
    if (!user || user.role !== "voter") {
      return res.status(403).json({ msg: "Not a voter" });
    }

    // ✅ voter state fetch
    const voter = await VoterSchema.findOne({ userId: user._id }).select("state");
    if (!voter || !voter.state) {
      return res.status(400).json({ msg: "State not found in voter details" });
    }

    const cleanState = String(voter.state).trim().toLowerCase();

    // ✅ fetch elections of voter's state
    const elections = await ElectionSchema.find({ state: cleanState })
      .sort({ start_date: 1 }); // nearest first

    // ✅ attach status + filter UPCOMING only
    const upcoming = elections
      .map((e) => ({
        ...e.toObject(),
        status: CALCULATEELECTIONSTATUS(e)
      }))
      .filter((e) => e.status === "UPCOMING");

    return res.status(200).json(upcoming);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}





//oru polling officer kk ongoing ellection mathram kanan

export async function GET_ONGOING_ELECTIONS_for_polling_officer(req, res) {
  try {
    const user = req.user;

    if (!user || String(user.role || "").toLowerCase() !== "polling officer") {
      return res.status(403).json({ msg: "Not a polling officer" });
    }

    const officer = await OfficerSchema.findOne({ userId: user._id }).select("state");
    if (!officer?.state) {
      return res.status(400).json({ msg: "State not found in officer details" });
    }

    const cleanState = String(officer.state).trim().toLowerCase();

    const elections = await ElectionSchema.find({ state: cleanState }).sort({ createdAt: -1 });

    const ongoing = elections
      .map((e) => ({ ...e.toObject(), status: CALCULATEELECTIONSTATUS(e) }))
      .filter((e) => e.status === "ONGOING");

    // ✅ ONGOING notification per officer user
    for (const e of ongoing) {
      await ensureOngoingNotificationForUser({ userId: user._id, election: e });
    }

    return res.status(200).json(ongoing);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}










export async function UPDATE_ELECTION_SCHEDULE(req, res) {
  try {
    const { id } = req.params;
    const user = req.user;

    const election = await ElectionSchema.findById(id);
    if (!election) return res.status(404).json({ msg: "Election not found" });

    // optional: restrict update only by creator
    if (String(election.createdBy) !== String(user._id)) {
      return res.status(403).json({ msg: "Not authorized" });
    }

    const {
      election_name,
      election_type,
      start_date,
      end_date,
      start_time,
      end_time,
      year,
      state,
    } = req.body;

    // ... keep your validations ...

    // update fields
    if (election_name) election.election_name = String(election_name).trim();
    if (election_type) election.election_type = election_type;

    // ✅ normalize state if updated
    if (state) election.state = String(state).trim().toLowerCase();
    if (year !== undefined) election.year = Number(year);

    if (start_date) election.start_date = new Date(start_date);
    if (end_date) election.end_date = new Date(end_date);
    if (start_time) election.start_time = start_time;
    if (end_time) election.end_time = end_time;

    await election.save();

    // ✅ notify users in election.state
    await notifyAllUsersInState({
      state: election.state,
      type: "ELECTION_UPDATED",
      title: "Election Updated",
      message: `${election.election_name} schedule/details updated by admin.`,
      meta: {
        electionId: election._id,
        redirect: { open: "", highlight: [], path: "" },
      },
    });

    return res.status(200).json({ msg: "Election schedule updated successfully", election });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}












// DELETE ELECTION (Admin only, safe)


export async function DELETE_ELECTION(req, res) {
  try {
    const { id } = req.params;
    const user = req.user;

    const election = await ElectionSchema.findById(id);
    if (!election) return res.status(404).json({ msg: "Election not found" });

    const now = new Date();
    if (new Date(election.start_date) <= now) {
      return res.status(400).json({ msg: "Cannot delete ongoing or past election" });
    }

    if (String(election.createdBy) !== String(user._id)) {
      return res.status(403).json({ msg: "Not authorized" });
    }

    // ✅ notify users before delete
    await notifyAllUsersInState({
      state: election.state,
      type: "ELECTION_DELETED",
      title: "Election Removed",
      message: `${election.election_name} has been removed by admin.`,
      meta: {
        electionId: election._id,
        redirect: { open: "", highlight: [], path: "" },
      },
    });

    await ElectionSchema.deleteOne({ _id: id });

    return res.status(200).json({ msg: "Election deleted successfully" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}





















//user pass word marannal // forgoat password


export async function FORGOT_PASSWORD_SEND_OTP(req, res) {
  try {
    const { email, phone_number } = req.body;

    if (!email && !phone_number) {
      return res.status(400).json({ msg: "Email or phone required" });
    }

    const query = email
      ? { email }
      : { phone_number: phone_number.replace(/\s+/g, "") };

    const user = await UserSchema.findOne(query);
    if (!user) {
      return res.status(404).json({ msg: "User not found" });
    }

    const otp = makeOtp();
    user.resetPasswordOtp = otp;
    user.resetPasswordOtpExpires = Date.now() + 5 * 60 * 1000; // 5 mins

    await user.save();

    if (email) {
      await sendOtpMail(email, otp);
    } else {
      await sendOtpSms(user.phone_number, otp);
    }

    return res.status(200).json({ msg: "OTP sent for password reset" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}




//password marannal email send cheythal aa email leekk otp varanulla function

export async function FORGOT_PASSWORD_VERIFY_OTP(req, res) {
  try {
    const { email, phone_number, otp } = req.body;

    if ((!email && !phone_number) || !otp) {
      return res.status(400).json({ msg: "Missing fields" });
    }

    const query = email
      ? { email }
      : { phone_number: phone_number.replace(/\s+/g, "") };

    const user = await UserSchema.findOne(query);
    if (!user) {
      return res.status(404).json({ msg: "User not found" });
    }

    if (
      user.resetPasswordOtp !== otp ||
      user.resetPasswordOtpExpires < Date.now()
    ) {
      return res.status(400).json({ msg: "Invalid or expired OTP" });
    }

    // ✅ Mark OTP verified
    user.resetPasswordOtpVerified = true;
    await user.save();

    return res.status(200).json({ msg: "OTP verified" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}





//password maranna userkk password reset cheyyanulla function

export async function RESET_PASSWORD(req, res) {
  try {
    const { email, phone_number, newpass, confirmpass } = req.body;

    if ((!email && !phone_number) || !newpass || !confirmpass) {
      return res.status(400).json({ msg: "All fields required" });
    }

    if (newpass !== confirmpass) {
      return res.status(400).json({ msg: "Password mismatch" });
    }

    const query = email
      ? { email }
      : { phone_number: phone_number.replace(/\s+/g, "") };

    const user = await UserSchema.findOne(query);
    if (!user || !user.resetPasswordOtpVerified) {
      return res.status(403).json({ msg: "OTP not verified" });
    }

    const hashed = await bcrypt.hash(newpass, 10);

    user.pass = hashed;
    user.passwordChangedAt = new Date();

    // 🔥 clear OTP fields
    user.resetPasswordOtp = null;
    user.resetPasswordOtpExpires = null;
    user.resetPasswordOtpVerified = false;

    await user.save();

    return res.status(200).json({ msg: "Password reset successful" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}







// returning officer kk thanne assign cheytha election and constituency and state leekk candidate ne add cheyyan



function electionTypeToConstituencyType(election_type) {
  if (election_type === "ASSEMBLY_ELECTION") return "ASSEMBLY";
  if (election_type === "LOKSABHA_ELECTION") return "LOKSABHA";
  return null;
}











function approvesForToElectionType(approves_for) {
  if (approves_for === "ASSEMBLY") return "ASSEMBLY_ELECTION";
  if (approves_for === "LOKSABHA") return "LOKSABHA_ELECTION";
  return null;
}

//ro kk candidate ne add cheyyanulla api

export async function RO_ADD_CANDIDATE(req, res) {
  try {
    const user = req.user;

    if (!user || user.role !== "returning officer") {
      return res.status(403).json({ msg: "Not a returning officer" });
    }

    const {
      candidate_name,
      candidate_email,
      candidate_id_number,
      party_name,
      party_symbol,
      ward,
    } = req.body;

    if (
      !candidate_name ||
      !candidate_email ||
      !candidate_id_number ||
      !party_name ||
      !party_symbol
    ) {
      return res.status(400).json({ msg: "Missing required fields" });
    }

    // ✅ fetch RO name (JWT may not contain name)
    const roUser = await UserSchema.findById(user._id).select("name email role").lean();
    const roName = String(roUser?.name || "").trim() || "Returning Officer";

    // ✅ get RO active assignment (no electionId from frontend)
    const assignment = await ReturningOfficerAssignment.findOne({
      roUserId: user._id,
      status: "ACTIVE",
    }).select(
      "state approves_for assembly_constituency_name loksabha_constituency_name electionId invitedLocation"
    );

    if (!assignment?.electionId) {
      return res.status(403).json({ msg: "No ACTIVE assignment found" });
    }

    const election = await ElectionSchema.findById(assignment.electionId).select(
      "election_name election_type state year"
    );

    if (!election) return res.status(404).json({ msg: "Election not found" });

    // ✅ ensure assignment approves_for matches election_type
    const expectedElectionType = approvesForToElectionType(assignment.approves_for);
    if (!expectedElectionType || election.election_type !== expectedElectionType) {
      return res.status(400).json({ msg: "Assignment does not match election type" });
    }

    const cleanState = String(assignment.state || "").trim().toLowerCase();
    const constituency_type = assignment.approves_for; // ASSEMBLY / LOKSABHA

    const assemblyName =
      constituency_type === "ASSEMBLY" ? assignment.assembly_constituency_name || "" : "";
    const loksabhaName =
      constituency_type === "LOKSABHA" ? assignment.loksabha_constituency_name || "" : "";

    if (constituency_type === "ASSEMBLY" && !assemblyName) {
      return res.status(400).json({ msg: "RO assignment missing assembly_constituency_name" });
    }
    if (constituency_type === "LOKSABHA" && !loksabhaName) {
      return res.status(400).json({ msg: "RO assignment missing loksabha_constituency_name" });
    }

    const candidate = await CandidateSchema.create({
      electionId: election._id,

      candidate_name: String(candidate_name).trim(),
      candidate_email: String(candidate_email).trim().toLowerCase(),
      candidate_id_number: String(candidate_id_number).trim(),

      party_name: String(party_name).trim(),
      party_symbol: String(party_symbol).trim(),

      state: cleanState,
      constituency_type,
      assembly_constituency_name: assemblyName,
      loksabha_constituency_name: loksabhaName,
      ward: ward ? String(ward).trim() : "",

      createdByRoUserId: user._id,
    });

    // ✅ send candidate mail (non-blocking)
    try {
      const constituencyLabel = constituency_type === "ASSEMBLY" ? assemblyName : loksabhaName;
      await sendCandidateAddedMail(candidate.candidate_email, {
        candidate_name: candidate.candidate_name,
        election_name: election.election_name,
        election_type: election.election_type,
        state: election.state,
        year: election.year,
        party_name: candidate.party_name,
        constituency: constituencyLabel,
        invitedLocation: assignment.invitedLocation,
      });
    } catch (mailErr) {
      console.log("Candidate mail failed:", mailErr?.message);
    }

    // ✅ ✅ ADMIN NOTIFICATION (RO + Election details included)
    try {
      const electionLabel = `${election.election_name} (${election.election_type}) - ${election.state}${election.year ? " " + election.year : ""}`;

      await notifyAllAdmins({
        type: "CANDIDATE_ADDED",
        title: "Candidate Added",
        message: `${roName} added candidate "${candidate.candidate_name}" (${candidate.party_name}) for ${electionLabel}.`,
        meta: {
          electionId: election._id,
          candidateId: candidate._id,
          roUserId: user._id,
          // ✅ extra meta (optional but useful)
          election_name: election.election_name,
          election_type: election.election_type,
          election_state: election.state,
          election_year: election.year,
          redirect: {
            path: `/admin/candidates/${candidate._id}`, // change to your frontend route
            screen: "CANDIDATE_DETAILS",
            open: "candidate_details",
            focusField: "candidate_name",
            highlight: ["candidate_name", "candidate_id_number", "party_name", "party_symbol"],
          },
        },
      });
    } catch (nErr) {
      console.log("Admin notification failed:", nErr?.message);
    }

    return res.status(201).json({
      msg: "Candidate added successfully",
      candidateId: candidate._id,
      election: {
        id: election._id,
        election_name: election.election_name,
        election_type: election.election_type,
      },
      scope: {
        state: cleanState,
        constituency_type,
        assembly_constituency_name: assemblyName || null,
        loksabha_constituency_name: loksabhaName || null,
      },
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({
        msg: "Duplicate candidate for this election",
        key: err.keyValue,
      });
    }
    return res.status(500).json({ error: err.message });
  }
}







//RO kk than add cheytha ella candidate ndeeyum details kanan

export async function RO_GET_MY_CANDIDATES(req, res) {
  try {
    const user = req.user;

    // ✅ role check
    if (!user || user.role !== "returning officer") {
      return res.status(403).json({ msg: "Not a returning officer" });
    }

    // ✅ active assignment fetch
    const assignment = await ReturningOfficerAssignment.findOne({
      roUserId: user._id,
      status: "ACTIVE",
    });

    if (!assignment) {
      return res.status(403).json({ msg: "No ACTIVE assignment found" });
    }

    const election = await ElectionSchema.findById(assignment.electionId)
      .select("election_name election_type year state");

    if (!election) {
      return res.status(404).json({ msg: "Election not found" });
    }

    const constituency_type = assignment.approves_for; // ASSEMBLY / LOKSABHA
    const state = String(assignment.state).toLowerCase();

    // ✅ base query
    const query = {
      electionId: assignment.electionId,
      state,
      constituency_type,
      createdByRoUserId: user._id,
    };

    // ✅ constituency filter
    if (constituency_type === "ASSEMBLY") {
      query.assembly_constituency_name = assignment.assembly_constituency_name;
    } else {
      query.loksabha_constituency_name = assignment.loksabha_constituency_name;
    }

    const candidates = await CandidateSchema.find(query)
      .select(
        "candidate_name candidate_email candidate_id_number party_name party_symbol constituency_type assembly_constituency_name loksabha_constituency_name ward createdAt"
      )
      .sort({ createdAt: -1 });

    return res.status(200).json({
      election: {
        id: election._id,
        election_name: election.election_name,
        election_type: election.election_type,
        year: election.year,
        state: election.state,
      },
      assignment_scope: {
        constituency_type,
        assembly_constituency_name: assignment.assembly_constituency_name || null,
        loksabha_constituency_name: assignment.loksabha_constituency_name || null,
      },
      total_candidates: candidates.length,
      candidates,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}





//ro kk candidate details edit cheyyanulla function


export async function RO_EDIT_CANDIDATE(req, res) {
  try {
    const user = req.user;
    if (!user || user.role !== "returning officer") {
      return res.status(403).json({ msg: "Not a returning officer" });
    }

    const { candidateId } = req.params;
    if (!candidateId) return res.status(400).json({ msg: "candidateId required" });

    // ✅ fetch RO name (JWT may not contain name)
    const roUser = await UserSchema.findById(user._id).select("name email role").lean();
    const roName = String(roUser?.name || "").trim() || "Returning Officer";

    // ✅ active assignment
    const assignment = await ReturningOfficerAssignment.findOne({
      roUserId: user._id,
      status: "ACTIVE",
    }).select(
      "electionId state approves_for assembly_constituency_name loksabha_constituency_name invitedLocation"
    );

    if (!assignment) {
      return res.status(403).json({ msg: "No ACTIVE assignment found" });
    }

    // ✅ candidate must belong to this RO + assignment election
    const candidate = await CandidateSchema.findOne({
      _id: candidateId,
      createdByRoUserId: user._id,
      electionId: assignment.electionId,
      state: String(assignment.state).trim().toLowerCase(),
      constituency_type: assignment.approves_for,
      ...(assignment.approves_for === "ASSEMBLY"
        ? { assembly_constituency_name: assignment.assembly_constituency_name }
        : { loksabha_constituency_name: assignment.loksabha_constituency_name }),
    });

    if (!candidate) {
      return res.status(404).json({ msg: "Candidate not found or not allowed" });
    }

    // ✅ election fetch
    const election = await ElectionSchema.findById(assignment.electionId).select(
      "election_name election_type state year start_date end_date start_time end_time isPaused"
    );
    if (!election) return res.status(404).json({ msg: "Election not found" });

    // ✅ block editing if election started (optional)
    const status = CALCULATEELECTIONSTATUS(election);
    if (status === "ONGOING" || status === "COMPLETED") {
      return res.status(400).json({ msg: `Cannot edit candidate. Election is ${status}` });
    }

    // ✅ allowed fields
    const {
      candidate_name,
      candidate_email,
      candidate_id_number,
      party_name,
      party_symbol,
      ward,
    } = req.body;

    const updates = {};

    if (typeof candidate_name === "string" && candidate_name.trim()) {
      updates.candidate_name = candidate_name.trim();
    }
    if (typeof candidate_email === "string" && candidate_email.trim()) {
      updates.candidate_email = candidate_email.trim().toLowerCase();
    }
    if (typeof candidate_id_number === "string" && candidate_id_number.trim()) {
      updates.candidate_id_number = candidate_id_number.trim();
    }
    if (typeof party_name === "string" && party_name.trim()) {
      updates.party_name = party_name.trim();
    }
    if (typeof party_symbol === "string" && party_symbol.trim()) {
      updates.party_symbol = party_symbol.trim();
    }
    if (ward !== undefined) {
      updates.ward = String(ward || "").trim();
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ msg: "No valid fields to update" });
    }

    // ✅ apply update
    await CandidateSchema.updateOne({ _id: candidate._id }, { $set: updates });

    // ✅ fetch updated
    const updated = await CandidateSchema.findById(candidate._id).select(
      "candidate_name candidate_email candidate_id_number party_name party_symbol constituency_type assembly_constituency_name loksabha_constituency_name ward updatedAt"
    );

    // ✅ send mail after update (don’t block response if mail fails)
    try {
      const constituencyLabel =
        updated.constituency_type === "ASSEMBLY"
          ? updated.assembly_constituency_name
          : updated.loksabha_constituency_name;

      await sendCandidateUpdatedMail(updated.candidate_email, {
        candidate_name: updated.candidate_name,
        candidate_id_number: updated.candidate_id_number,
        party_name: updated.party_name,
        ward: updated.ward,

        election_name: election.election_name,
        election_type: election.election_type,
        state: election.state,
        year: election.year,
        constituency: constituencyLabel,
      });
    } catch (mailErr) {
      console.log("Candidate update mail failed:", mailErr?.message);
    }

    // ✅ ✅ ADMIN NOTIFICATION (RO + Election info included)
    try {
      const electionLabel = `${election.election_name} (${election.election_type}) - ${election.state}${election.year ? " " + election.year : ""}`;

      await notifyAllAdmins({
        type: "CANDIDATE_UPDATED",
        title: "Candidate Updated",
        message: `${roName} updated candidate "${updated.candidate_name}" (${updated.party_name}) in ${electionLabel}.`,
        meta: {
          electionId: assignment.electionId,
          candidateId: candidate._id,
          roUserId: user._id,

          // ✅ extra election meta (optional but useful)
          election_name: election.election_name,
          election_type: election.election_type,
          election_state: election.state,
          election_year: election.year,

          redirect: {
            path: `/admin/candidates/${candidate._id}`, // change if your frontend route is different
            screen: "CANDIDATE_DETAILS",
            open: "candidate_details",
            focusField: "candidate_name",
            highlight: ["candidate_name", "candidate_id_number", "party_name", "party_symbol", "ward"],
          },
        },
      });
    } catch (nErr) {
      console.log("Admin notification failed:", nErr?.message);
    }

    return res.status(200).json({
      msg: "Candidate updated successfully",
      candidate: updated,
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ msg: "Duplicate candidate field", key: err.keyValue });
    }
    return res.status(500).json({ error: err.message });
  }
}










//ro kk candidate ne delete cheyyanulla function

export async function RO_DELETE_CANDIDATE(req, res) {
  try {
    const user = req.user;

    // ✅ only RO
    if (!user || user.role !== "returning officer") {
      return res.status(403).json({ msg: "Not a returning officer" });
    }

    const { candidateId } = req.params;
    if (!candidateId) return res.status(400).json({ msg: "candidateId required" });

    // ✅ fetch RO name (JWT may not contain name)
    const roUser = await UserSchema.findById(user._id).select("name email role").lean();
    const roName = String(roUser?.name || "").trim() || "Returning Officer";

    // ✅ active assignment
    const assignment = await ReturningOfficerAssignment.findOne({
      roUserId: user._id,
      status: "ACTIVE",
    }).select("electionId state approves_for assembly_constituency_name loksabha_constituency_name");

    if (!assignment) {
      return res.status(403).json({ msg: "No ACTIVE assignment found" });
    }

    // ✅ candidate must belong to this RO + same assignment election + same scope
    const candidate = await CandidateSchema.findOne({
      _id: candidateId,
      createdByRoUserId: user._id,
      electionId: assignment.electionId,
      state: String(assignment.state).trim().toLowerCase(),
      constituency_type: assignment.approves_for,
      ...(assignment.approves_for === "ASSEMBLY"
        ? { assembly_constituency_name: assignment.assembly_constituency_name }
        : { loksabha_constituency_name: assignment.loksabha_constituency_name }),
    });

    if (!candidate) {
      return res.status(404).json({ msg: "Candidate not found or not allowed" });
    }

    // ✅ election check (block delete if started)
    const election = await ElectionSchema.findById(assignment.electionId).select(
      "election_name election_type state year start_date end_date start_time end_time isPaused"
    );
    if (!election) return res.status(404).json({ msg: "Election not found" });

    const st = CALCULATEELECTIONSTATUS(election);
    if (st === "ONGOING" || st === "COMPLETED") {
      return res.status(400).json({ msg: `Cannot delete candidate. Election is ${st}` });
    }

    // ✅ keep data for email before delete
    const constituencyLabel =
      candidate.constituency_type === "ASSEMBLY"
        ? candidate.assembly_constituency_name
        : candidate.loksabha_constituency_name;

    const mailData = {
      candidate_name: candidate.candidate_name,
      candidate_id_number: candidate.candidate_id_number,
      party_name: candidate.party_name,
      ward: candidate.ward,

      election_name: election.election_name,
      election_type: election.election_type,
      state: election.state,
      year: election.year,
      constituency: constituencyLabel,
    };

    // ✅ delete
    await CandidateSchema.deleteOne({ _id: candidate._id });

    // ✅ send mail (recommended)
    try {
      await sendCandidateDeletedMail(candidate.candidate_email, mailData);
    } catch (mailErr) {
      console.log("Candidate delete mail failed:", mailErr?.message);
    }

    // ✅ ✅ ADMIN NOTIFICATION (RO + Election info included)
    try {
      const electionLabel = `${election.election_name} (${election.election_type}) - ${election.state}${election.year ? " " + election.year : ""}`;

      await notifyAllAdmins({
        type: "CANDIDATE_DELETED",
        title: "Candidate Deleted",
        message: `${roName} deleted candidate "${candidate.candidate_name}" (${candidate.party_name}) from ${electionLabel}.`,
        meta: {
          electionId: assignment.electionId,
          candidateId: candidate._id,
          roUserId: user._id,

          // ✅ extra election meta (optional but useful)
          election_name: election.election_name,
          election_type: election.election_type,
          election_state: election.state,
          election_year: election.year,

          redirect: {
            path: "/admin/candidates", // delete ശേഷം list page
            screen: "CANDIDATES",
            open: "candidates_list",
            focusField: "search",
            highlight: ["search"],
          },
        },
      });
    } catch (nErr) {
      console.log("Admin notification failed:", nErr?.message);
    }

    return res.status(200).json({
      msg: "Candidate deleted successfully",
      candidateId: String(candidate._id),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}



//oru voter kk ippo nadakkunna allengil ongoing aaya election le candidate ne kananulla function


export async function GET_ONGOING_ELECTION_CANDIDATES_FOR_VOTER(req, res) {
  try {
    const user = req.user;

    // ✅ only voter
    if (!user || user.role !== "voter") {
      return res.status(403).json({ msg: "Not a voter" });
    }

    // ✅ get voter details
    const voter = await VoterSchema.findOne({ userId: user._id }).select(
      "state assembly_consistency lokhasabha_consistency"
    );

    if (!voter || !voter.state) {
      return res.status(400).json({ msg: "Voter state not found" });
    }

    const cleanState = String(voter.state).trim().toLowerCase();

    // ✅ get ONGOING elections in voter's state
    const elections = await ElectionSchema.find({ state: cleanState });

    const ongoingElection = elections.find(
      (e) => CALCULATEELECTIONSTATUS(e) === "ONGOING"
    );

    if (!ongoingElection) {
      return res.status(404).json({ msg: "No ongoing election found" });
    }

    // ✅ determine constituency type
    let constituency_type = null;
    let constituency_name = null;

    if (ongoingElection.election_type === "ASSEMBLY_ELECTION") {
      constituency_type = "ASSEMBLY";
      constituency_name = voter.assembly_consistency;
    }

    if (ongoingElection.election_type === "LOKSABHA_ELECTION") {
      constituency_type = "LOKSABHA";
      constituency_name = voter.lokhasabha_consistency;
    }

    if (!constituency_name) {
      return res.status(400).json({
        msg: "Voter constituency not found for this election type",
      });
    }

    // ✅ build candidate query
    const query = {
      electionId: ongoingElection._id,
      state: cleanState,
      constituency_type,
      ...(constituency_type === "ASSEMBLY"
        ? { assembly_constituency_name: constituency_name }
        : { loksabha_constituency_name: constituency_name }),
    };

    // ✅ fetch candidates
    const candidates = await CandidateSchema.find(query).select(
      "candidate_name candidate_email candidate_id_number party_name party_symbol constituency_type assembly_constituency_name loksabha_constituency_name ward createdAt"
    );

    return res.status(200).json({
      election: {
        id: ongoingElection._id,
        election_name: ongoingElection.election_name,
        election_type: ongoingElection.election_type,
        state: ongoingElection.state,
        year: ongoingElection.year,
        status: "ONGOING",
      },
      voter_scope: {
        constituency_type,
        constituency_name,
      },
      total_candidates: candidates.length,
      candidates,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}



//oru adminkk ella election leeyum candidate ne kananum & filter cheyth kananum ulla function



export async function ADMIN_GET_ALL_CANDIDATES(req, res) {
  try {
    const user = req.user;

    // ✅ only admin
    if (!user || user.role !== "Admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const {
      status,              // UPCOMING | ONGOING | COMPLETED
      state,
      election_type,
      constituency_type,
      electionId
    } = req.query;

    // ✅ fetch all elections
    let elections = await ElectionSchema.find({}).select(
      "election_name election_type state year start_date end_date start_time end_time isPaused"
    );

    // ✅ filter by election status (if provided)
    if (status) {
      elections = elections.filter(
        (e) => CALCULATEELECTIONSTATUS(e) === status
      );
    }

    // ✅ filter by election_type
    if (election_type) {
      elections = elections.filter(
        (e) => e.election_type === election_type
      );
    }

    // ✅ filter by state
    if (state) {
      const cleanState = String(state).trim().toLowerCase();
      elections = elections.filter(
        (e) => String(e.state).toLowerCase() === cleanState
      );
    }

    // ✅ filter by electionId
    if (electionId) {
      elections = elections.filter(
        (e) => String(e._id) === String(electionId)
      );
    }

    if (elections.length === 0) {
      return res.status(200).json({
        total_candidates: 0,
        candidates: []
      });
    }

    const electionIds = elections.map((e) => e._id);

    // ✅ build candidate query
    const candidateQuery = {
      electionId: { $in: electionIds }
    };

    if (state) {
      candidateQuery.state = String(state).trim().toLowerCase();
    }

    if (constituency_type) {
      candidateQuery.constituency_type = constituency_type;
    }

    // ✅ fetch candidates
    const candidates = await CandidateSchema.find(candidateQuery)
      .populate("electionId", "election_name election_type state year")
      .sort({ createdAt: -1 });

    // ✅ format response
    const formatted = candidates.map((c) => ({
      candidate_id: c._id,
      candidate_name: c.candidate_name,
      candidate_email: c.candidate_email,
      candidate_id_number: c.candidate_id_number,
      party_name: c.party_name,
      party_symbol: c.party_symbol,
      ward: c.ward,

      state: c.state,
      constituency_type: c.constituency_type,
      constituency_name:
        c.constituency_type === "ASSEMBLY"
          ? c.assembly_constituency_name
          : c.loksabha_constituency_name,

      election: {
        id: c.electionId?._id,
        name: c.electionId?.election_name,
        type: c.electionId?.election_type,
        state: c.electionId?.state,
        year: c.electionId?.year,
        status: CALCULATEELECTIONSTATUS(c.electionId),
      },

      createdAt: c.createdAt
    }));

    return res.status(200).json({
      total_candidates: formatted.length,
      candidates: formatted
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}









//voter kk voting samayath ongoing aaya electionde candidates ne kanan


export async function VOTER_GET_ONGOING_ELECTION_CANDIDATES(req, res) {
  try {
    const user = req.user;

    if (!user || user.role !== "voter") {
      return res.status(403).json({ msg: "Not a voter" });
    }

    // ✅ user active + otp verified (recommended)
    const dbUser = await UserSchema.findById(user._id).select("isActive isVerified");
    if (!dbUser || dbUser.isActive === false) {
      return res.status(403).json({ msg: "Account blocked by admin" });
    }
    if (dbUser.isVerified !== true) {
      return res.status(403).json({ msg: "OTP not verified" });
    }

    // ✅ voter details verified check
    const voter = await VoterSchema.findOne({ userId: user._id })
      .select("state assembly_consistency lokhasabha_consistency ward details_verified");

    if (!voter) return res.status(404).json({ msg: "Voter details not found" });
    if (voter.details_verified !== true) {
      return res.status(403).json({ msg: "Please confirm voter details to view candidates" });
    }

    const state = String(voter.state || "").trim().toLowerCase();
    if (!state) return res.status(400).json({ msg: "Voter state missing" });

    // ✅ ongoing election in voter state
    const elections = await ElectionSchema.find({ state }).sort({ start_date: -1 });
    const ongoing = elections.find((e) => CALCULATEELECTIONSTATUS(e) === "ONGOING");

    if (!ongoing) {
      return res.status(404).json({ msg: "No ongoing election in your state" });
    }

    const constituency_type =
      ongoing.election_type === "ASSEMBLY_ELECTION" ? "ASSEMBLY" : "LOKSABHA";

    const assemblyName = String(voter.assembly_consistency || "").trim();
    const loksabhaName = String(voter.lokhasabha_consistency || "").trim();

    if (constituency_type === "ASSEMBLY" && !assemblyName) {
      return res.status(400).json({ msg: "Voter assembly_consistency missing" });
    }
    if (constituency_type === "LOKSABHA" && !loksabhaName) {
      return res.status(400).json({ msg: "Voter lokhasabha_consistency missing" });
    }

    const query = {
      electionId: ongoing._id,
      state,
      constituency_type,
      ...(constituency_type === "ASSEMBLY"
        ? { assembly_constituency_name: assemblyName }
        : { loksabha_constituency_name: loksabhaName }),
    };

    const candidates = await CandidateSchema.find(query)
      .select("candidate_name party_name party_symbol candidate_id_number constituency_type assembly_constituency_name loksabha_constituency_name ward")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      election: {
        electionId: ongoing._id,
        election_name: ongoing.election_name,
        election_type: ongoing.election_type,
        state: ongoing.state,
        year: ongoing.year,
        status: "ONGOING",
      },
      scope: {
        constituency_type,
        constituency_name: constituency_type === "ASSEMBLY" ? assemblyName : loksabhaName,
      },
      total_candidates: candidates.length,
      candidates,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}







//voterkk oru election ongoing aayal aa electionde nare yulla vote enna button press cheythal vote cheyyanavum





function makeCertificateNo() {
  const code = crypto.randomBytes(3).toString("hex").toUpperCase();
  const year = new Date().getFullYear();
  return `CERT-${year}-${code}`;
}


//voter kk vote cheyth kazhinjalum vote cheytha certificate download cheyyanulla function


export async function VOTER_GET_MY_CERTIFICATES(req, res) {
  try {
    const user = req.user;
    if (!user || user.role !== "voter") return res.status(403).json({ msg: "Not a voter" });

    const certs = await VoteCertificate.find({ voterUserId: user._id })
      .select("certificateNo election_name election_type state year pdfUrl issuedAt createdAt")
      .sort({ createdAt: -1 });

    return res.status(200).json({ total: certs.length, certificates: certs });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}





//oru voter kk thande single certificate labhikkan


export async function VOTER_GET_CERTIFICATE_BY_ID(req, res) {
  try {
    const user = req.user;
    if (!user || user.role !== "voter") return res.status(403).json({ msg: "Not a voter" });

    const { id } = req.params;
    const cert = await VoteCertificate.findOne({ _id: id, voterUserId: user._id });

    if (!cert) return res.status(404).json({ msg: "Certificate not found" });

    return res.status(200).json({
      certificateNo: cert.certificateNo,
      election_name: cert.election_name,
      pdfUrl: cert.pdfUrl,
      issuedAt: cert.issuedAt,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}




















// mask helpers
function maskEpic(epic) {
  const e = String(epic || "");
  if (e.length <= 4) return "****";
  return e.slice(0, 2) + "******" + e.slice(-2); // ex: AB******45
}



async function getOngoingElectionForState(state) {
  const cleanState = String(state || "").trim().toLowerCase();
  if (!cleanState) return null;

  const elections = await ElectionSchema.find({
    state: cleanState,
    isPaused: { $ne: true },
  })
    .select("election_name election_type state year start_date end_date start_time end_time isPaused")
    .sort({ start_date: -1 });

  return elections.find((e) => CALCULATEELECTIONSTATUS(e) === "ONGOING") || null;
}

function constituencyTypeFromElection(election) {
  if (!election) return null;
  if (election.election_type === "ASSEMBLY_ELECTION") return "ASSEMBLY";
  if (election.election_type === "LOKSABHA_ELECTION") return "LOKSABHA";
  return null;
}

function isVoterEligibleForElection(voterDoc, electionDoc) {
  if (!voterDoc || !electionDoc) return false;

  const voterState = String(voterDoc.state || "").trim().toLowerCase();
  const electionState = String(electionDoc.state || "").trim().toLowerCase();
  if (!voterState || voterState !== electionState) return false;

  if (electionDoc.election_type === "ASSEMBLY_ELECTION") {
    return !!String(voterDoc.assembly_consistency || "").trim();
  }
  if (electionDoc.election_type === "LOKSABHA_ELECTION") {
    return !!String(voterDoc.lokhasabha_consistency || "").trim();
  }
  return false;
}



//oru polling officerkk oru voter polling station l vann vote cheythal ath offline vote aayi reghappeduthanulla api


export async function OFFICER_MARK_VOTER_AS_VOTED(req, res) {
  try {
    const officerUser = req.user;

    if (!officerUser || officerUser.role !== "polling officer") {
      return res.status(403).json({ msg: "Not a polling officer" });
    }

    const { voterId, epic_input } = req.body;
    if (!voterId || !epic_input) {
      return res.status(400).json({ msg: "voterId and epic_input are required" });
    }

    const officer = await OfficerSchema.findOne({ userId: officerUser._id }).select("state");
    if (!officer?.state) return res.status(400).json({ msg: "Officer state not found" });

    const officerState = String(officer.state).trim().toLowerCase();

    const ongoingElection = await getOngoingElectionForState(officerState);
    if (!ongoingElection) {
      return res.status(400).json({ msg: "No ongoing election in your state" });
    }

    // ✅ PAUSE BLOCK (IMPORTANT)
    if (ongoingElection.isPaused === true) {
      return res.status(403).json({ msg: "Election is paused. Offline vote marking disabled." });
    }

    const voter = await VoterSchema.findById(voterId).select(
      "userId epic_number state assembly_consistency lokhasabha_consistency"
    );

    if (!voter) return res.status(404).json({ msg: "Voter not found" });

    // ✅ state restriction
    const voterState = String(voter.state || "").trim().toLowerCase();
    if (voterState !== officerState) {
      return res.status(403).json({ msg: "You can mark only your state voters" });
    }

    // ✅ eligibility check
    if (!isVoterEligibleForElection(voter, ongoingElection)) {
      return res.status(403).json({ msg: "This voter is not eligible for the ongoing election" });
    }

    // ✅ epic verify
    if (String(voter.epic_number).trim() !== String(epic_input).trim()) {
      return res.status(401).json({ msg: "EPIC number mismatch" });
    }

    const voterUserId = voter.userId; // ObjectId of User

    // ✅ already voted online?
    const online = await VoteSchema.findOne({
      electionId: ongoingElection._id,
      voterUserId,
    }).select("_id");

    // ✅ already voted offline?
    const offline = await OfflineVoteSchema.findOne({
      electionId: ongoingElection._id,
      voterUserId,
    }).select("_id");

    if (online || offline) {
      return res.status(409).json({
        msg: "Already voted",
        election_name: ongoingElection.election_name,
        vote_status: "HAS_VOTED",
      });
    }

    // ✅ create offline vote
    const saved = await OfflineVoteSchema.create({
      voterUserId,
      electionId: ongoingElection._id,
      markedByOfficerUserId: officerUser._id,
      state: officerState,
      constituency_type: constituencyTypeFromElection(ongoingElection), // "ASSEMBLY"/"LOKSABHA"
      castAt: new Date(),
    });

    // ✅ NOTIFICATION to voter
    await createNotification({
      userId: voterUserId, // ✅ voter user _id
      type: "OFFLINE_VOTE_MARKED",
      title: "Vote Recorded at Polling Station",
      message: `Your vote has been recorded offline for ${ongoingElection.election_name}.`,
      meta: {
        electionId: ongoingElection._id,
        offlineVoteId: saved._id,
        redirect: {
          screen: "VOTE_STATUS",
          path: `/voter/vote-status?electionId=${ongoingElection._id}`,
          focusField: null,
        },
      },
    });

    return res.status(201).json({
      msg: "Marked as voted successfully",
      election_name: ongoingElection.election_name,
      vote_status: "HAS_VOTED",
      offlineVoteId: saved._id,
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ msg: "Already marked as voted (duplicate)" });
    }
    return res.status(500).json({ error: err.message });
  }
}





//adminkk ella votereyum kananulla api(eethelum election ongoing aayal athil vote cheythavarude status(pending,voted )kanikkum)


export function getElectionWindowIST(election) {
  const [sh, sm] = String(election.start_time).split(":").map(Number);
  const [eh, em] = String(election.end_time).split(":").map(Number);

  const start = DateTime.fromJSDate(new Date(election.start_date), { zone: "Asia/Kolkata" })
    .set({ hour: sh, minute: sm, second: 0, millisecond: 0 });

  const end = DateTime.fromJSDate(new Date(election.end_date), { zone: "Asia/Kolkata" })
    .set({ hour: eh, minute: em, second: 0, millisecond: 0 });

  return { start, end };
}

export function isElectionOngoingIST(election) {
  if (!election) return false;
  if (election.isPaused === true) return false;

  const now = DateTime.now().setZone("Asia/Kolkata");
  const { start, end } = getElectionWindowIST(election);

  return now >= start && now <= end;
}




export async function findOngoingElectionIST() {
  const candidates = await ElectionSchema.find({ isPaused: false })
    .sort({ createdAt: -1 })
    .limit(30)
    .lean();

  return candidates.find(isElectionOngoingIST) || null;
}












//ella votereyum adminkk kanan (election ongoing aayaal athil vote cheythavarude status kanikkum allathavarkk normal)



function isEligibleForElection(voter, election) {
  if (!voter || !election) return false;

  const voterState = (voter.state || "").toLowerCase().trim();
  const electionState = (election.state || "").toLowerCase().trim();
  if (!voterState || !electionState) return false;

  if (voterState !== electionState) return false;

  if (election.election_type === "ASSEMBLY_ELECTION") {
    return Boolean(voter.assembly_consistency); // or constituency name
  }

  if (election.election_type === "LOKSABHA_ELECTION") {
    return Boolean(voter.lokhasabha_consistency); // or constituency name
  }

  return false;
}












//adminkk ella voter nee yum kananulla api



// export async function GET_ALL_VOTERS(req, res) {
//   try {
//     const ongoingElection = await findOngoingElectionIST();

//     const voters = await VoterSchema.find()
//       .select(
//         "photo gender age state district ward assembly_consistency lokhasabha_consistency epic_number userId details_verified createdAt"
//       )
//       .populate({
//         path: "userId",
//         select: "name isVerified _id",
//       })
//       .lean();

//     // ✅ If no ongoing election => return normal list (like before)
//     if (!ongoingElection) {
//       const result = voters.map((v) => {
//         const otpVerified = v.userId?.isVerified === true;
//         const detailsVerified = v.details_verified === true;

//         return {
//           id: v._id,
//           photo: v.photo || null,
//           name: v.userId?.name || null,

//           epic_number: v.epic_number || null,
//           gender: v.gender || null,
//           age: v.age ?? null,

//           state: v.state || null,
//           district: v.district || null,
//           ward: v.ward || null,

//           assembly_consistency: v.assembly_consistency || null,
//           lokhasabha_consistency: v.lokhasabha_consistency || null,

//           otp_verified: otpVerified,
//           details_verified: detailsVerified,
//           verification_status: otpVerified && detailsVerified ? "VERIFIED" : "PENDING",

//           // election info normal
//           election_name: null,
//           vote_status: null,

//           created_at: v.createdAt || null,
//         };
//       });

//       return res.status(200).json({
//         election: null,
//         count: result.length,
//         data: result,
//       });
//     }

//     // ✅ Ongoing election exists
//     // Find eligible voters (participants)
//     const eligibleVoters = voters.filter((v) => isEligibleForElection(v, ongoingElection));

//     // we must check vote by voterUserId (because Vote schema uses voterUserId)
//     const eligibleUserIds = eligibleVoters.map((v) => v.userId?._id).filter(Boolean);

//     // fetch voted users from Vote and OfflineVote
//     const onlineVotes = await VoteSchema.find({
//       electionId: ongoingElection._id,
//       voterUserId: { $in: eligibleUserIds },
//     })
//       .select("voterUserId")
//       .lean();

//     const offlineVotes = await OfflineVoteSchema.find({
//       electionId: ongoingElection._id,
//       voterUserId: { $in: eligibleUserIds },
//     })
//       .select("voterUserId")
//       .lean();

//     const votedSet = new Set([
//       ...onlineVotes.map((x) => String(x.voterUserId)),
//       ...offlineVotes.map((x) => String(x.voterUserId)),
//     ]);

//     const result = voters.map((v) => {
//       const otpVerified = v.userId?.isVerified === true;
//       const detailsVerified = v.details_verified === true;

//       const eligible = isEligibleForElection(v, ongoingElection);

//       let vote_status = null;
//       let election_name = null;

//       if (eligible) {
//         election_name = ongoingElection.election_name;
//         const uid = v.userId?._id ? String(v.userId._id) : null;
//         vote_status = uid && votedSet.has(uid) ? "VOTED" : "PENDING";
//       }

//       return {
//         id: v._id,
//         photo: v.photo || null,
//         name: v.userId?.name || null,

//         epic_number: v.epic_number || null,
//         gender: v.gender || null,
//         age: v.age ?? null,

//         state: v.state || null,
//         district: v.district || null,
//         ward: v.ward || null,

//         assembly_consistency: v.assembly_consistency || null,
//         lokhasabha_consistency: v.lokhasabha_consistency || null,

//         otp_verified: otpVerified,
//         details_verified: detailsVerified,
//         verification_status: otpVerified && detailsVerified ? "VERIFIED" : "PENDING",

//         // ✅ election details only for eligible voters
//         election_name,
//         vote_status,

//         created_at: v.createdAt || null,
//       };
//     });

//     return res.status(200).json({
//       election: {
//         id: ongoingElection._id,
//         election_name: ongoingElection.election_name,
//         election_type: ongoingElection.election_type,
//         state: ongoingElection.state,
//         year: ongoingElection.year,
//       },
//       count: result.length,
//       data: result,
//     });
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// }



























export async function GET_ALL_VOTERS(req, res) {
  try {
    const ongoingElection = await findOngoingElectionIST();

    const voters = await VoterSchema.find()
      .select(
        "photo gender age state district ward assembly_consistency lokhasabha_consistency epic_number aadhaar_number userId details_verified createdAt"
      )
      .populate({
        path: "userId",
        select: "name isVerified _id isActive",   // ✅ added isActive
      })
      .lean();

    // ✅ If no ongoing election => return normal list (like before)
    if (!ongoingElection) {
      const result = voters.map((v) => {
        const otpVerified = v.userId?.isVerified === true;
        const detailsVerified = v.details_verified === true;

        return {
          id: v._id,

          userId: v.userId?._id,                 // ✅ IMPORTANT (for block/unblock)
          isActive: v.userId?.isActive ?? true,  // ✅ IMPORTANT (blocked UI)

          photo: v.photo || null,
          name: v.userId?.name || null,

          epic_number: v.epic_number || null,
                    aadhaar_number: v.aadhaar_number || null,

          gender: v.gender || null,
          age: v.age ?? null,

          state: v.state || null,
          district: v.district || null,
          ward: v.ward || null,

          assembly_consistency: v.assembly_consistency || null,
          lokhasabha_consistency: v.lokhasabha_consistency || null,

          otp_verified: otpVerified,
          details_verified: detailsVerified,
          verification_status: otpVerified && detailsVerified ? "VERIFIED" : "PENDING",

          election_name: null,
          vote_status: null,

          created_at: v.createdAt || null,
        };
      });

      return res.status(200).json({
        election: null,
        count: result.length,
        data: result,
      });
    }

    // ✅ Ongoing election exists
    const eligibleVoters = voters.filter((v) => isEligibleForElection(v, ongoingElection));
    const eligibleUserIds = eligibleVoters.map((v) => v.userId?._id).filter(Boolean);

    const onlineVotes = await VoteSchema.find({
      electionId: ongoingElection._id,
      voterUserId: { $in: eligibleUserIds },
    })
      .select("voterUserId")
      .lean();

    const offlineVotes = await OfflineVoteSchema.find({
      electionId: ongoingElection._id,
      voterUserId: { $in: eligibleUserIds },
    })
      .select("voterUserId")
      .lean();

    const votedSet = new Set([
      ...onlineVotes.map((x) => String(x.voterUserId)),
      ...offlineVotes.map((x) => String(x.voterUserId)),
    ]);

    const result = voters.map((v) => {
      const otpVerified = v.userId?.isVerified === true;
      const detailsVerified = v.details_verified === true;

      const eligible = isEligibleForElection(v, ongoingElection);

      let vote_status = null;
      let election_name = null;

      if (eligible) {
        election_name = ongoingElection.election_name;
        const uid = v.userId?._id ? String(v.userId._id) : null;
        vote_status = uid && votedSet.has(uid) ? "VOTED" : "PENDING";
      }

      return {
        id: v._id,

        userId: v.userId?._id,                 // ✅ IMPORTANT
        isActive: v.userId?.isActive ?? true,  // ✅ IMPORTANT

        photo: v.photo || null,
        name: v.userId?.name || null,

        epic_number: v.epic_number || null,
        gender: v.gender || null,
        age: v.age ?? null,

        state: v.state || null,
        district: v.district || null,
        ward: v.ward || null,

        assembly_consistency: v.assembly_consistency || null,
        lokhasabha_consistency: v.lokhasabha_consistency || null,

        otp_verified: otpVerified,
        details_verified: detailsVerified,
        verification_status: otpVerified && detailsVerified ? "VERIFIED" : "PENDING",

        election_name,
        vote_status,

        created_at: v.createdAt || null,
      };
    });

    return res.status(200).json({
      election: {
        id: ongoingElection._id,
        election_name: ongoingElection.election_name,
        election_type: ongoingElection.election_type,
        state: ongoingElection.state,
        year: ongoingElection.year,
      },
      count: result.length,
      data: result,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}











export async function GET_SINGLE_VOTER_DETAILS_FOR_ADMIN(req, res) {
  try {
    const { id } = req.params;

    const voter = await VoterSchema.findById(id)
      .select(
        "photo date_of_birth gender age parent_name address state district pin_code ward assembly_consistency lokhasabha_consistency aadhaar_number epic_number details_verified createdAt updatedAt userId"
      )
      .populate({
        path: "userId",
        select: "name email phone_number isVerified role _id",
      })
      .lean();

    if (!voter) return res.status(404).json({ msg: "Voter not found" });

    // mask helpers
    const maskEmail = (email) => {
      if (!email) return null;
      const [name, domain] = email.split("@");
      if (!domain) return null;
      if (name.length <= 4) return name[0] + "***@" + domain;
      return name.slice(0, 2) + "****" + name.slice(-2) + "@" + domain;
    };

    const maskPhone = (phone) => {
      if (!phone) return null;
      const str = String(phone);
      if (str.length < 6) return "***";
      return str.slice(0, 2) + "******" + str.slice(-2);
    };

    const aadhaarStr = voter.aadhaar_number ? String(voter.aadhaar_number) : "";
    const aadhaar_last4 = aadhaarStr.length >= 4 ? aadhaarStr.slice(-4) : null;

    const otpVerified = voter.userId?.isVerified === true;
    const detailsVerified = voter.details_verified === true;

    // ✅ election conditional
    const ongoingElection = await findOngoingElectionIST();

    let election_name = null;
    let vote_status = null;

    if (ongoingElection && isEligibleForElection(voter, ongoingElection)) {
      election_name = ongoingElection.election_name;

      const voterUserId = voter.userId?._id; // populate -_id => might be missing!
      // IMPORTANT FIX: you used "-_id" in populate select, so _id won't exist.
      // So for single voter, change populate select to keep _id OR use voter.userId from voter document.
    }

    /**
     * ✅ IMPORTANT NOTE (MUST DO):
     * Your populate select has "-_id", so voter.userId._id is missing.
     * Voting collections use voterUserId (ObjectId of User).
     * So for this API, we need user's id. Best:
     *   populate: select: "name email phone_number isVerified role"
     * and DO NOT exclude _id
     */

    // ✅ Re-fetch minimal userId from voter doc itself:
    const voterUserId = voter.userId?._id || voter.userId; // if your schema stores ObjectId in userId
    // But because you populated with -_id, voter.userId becomes object without _id.
    // So safest: query voter again without populate? Not needed.
    // Best fix: remove "-_id" in populate select (do that).

    if (ongoingElection && isEligibleForElection(voter, ongoingElection)) {
      election_name = ongoingElection.election_name;

      // check voted
      const online = await VoteSchema.findOne({
        electionId: ongoingElection._id,
        voterUserId: voter.userId, // if voter.userId is ObjectId in DB (before populate)
      })
        .select("_id")
        .lean();

      const offline = await OfflineVoteSchema.findOne({
        electionId: ongoingElection._id,
        voterUserId: voter.userId,
      })
        .select("_id")
        .lean();

      vote_status = online || offline ? "VOTED" : "PENDING";
    }

    return res.status(200).json({
      id: voter._id,
 userId: v.userId?._id,                 // ✅ IMPORTANT
        isActive: v.userId?.isActive ?? true,  // ✅ IMPORTANT
      photo: voter.photo || null,
      name: voter.userId?.name || null,

      email: maskEmail(voter.userId?.email),
      phone_number: maskPhone(voter.userId?.phone_number),

      otp_verified: otpVerified,
      details_verified: detailsVerified,
      verification_status: otpVerified && detailsVerified ? "VERIFIED" : "PENDING",

      epic_number: voter.epic_number || null,
      gender: voter.gender || null,
      date_of_birth: voter.date_of_birth || null,
      age: voter.age ?? null,
      parent_name: voter.parent_name || null,

      address: voter.address || null,
      state: voter.state || null,
      district: voter.district || null,
      pin_code: voter.pin_code ?? null,
      ward: voter.ward || null,

      assembly_consistency: voter.assembly_consistency || null,
      lokhasabha_consistency: voter.lokhasabha_consistency || null,

      aadhaar_last4,

      // ✅ new fields
      election_name,
      vote_status,

      created_at: voter.createdAt || null,
      updated_at: voter.updatedAt || null,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}





//oru voter website vazhi vote cheyth veendum vote cheyyan polling station leekk vannaal aa votere polling officer kk report adikkanulla function




export async function OFFICER_REPORT_VOTER(req, res) {
  try {
    const officerUser = req.user;

    if (!officerUser || officerUser.role !== "polling officer") {
      return res.status(403).json({ msg: "Not a polling officer" });
    }

    const { voterId, epic_input, reason, note } = req.body;
    if (!voterId || !epic_input) {
      return res.status(400).json({ msg: "voterId and epic_input are required" });
    }

    // ✅ officer details
    const officer = await OfficerSchema.findOne({ userId: officerUser._id }).select("state _id userId");
    if (!officer?.state) return res.status(400).json({ msg: "Officer state not found" });

    const officerState = String(officer.state).trim().toLowerCase();

    // ✅ fetch officer user (for name)
    const officerUserDoc = await UserSchema.findById(officerUser._id).select("name email role").lean();
    const officerName = String(officerUserDoc?.name || "").trim() || "Polling Officer";

    // ✅ ongoing election for that state
    const ongoingElection = await getOngoingElectionForState(officerState);
    if (!ongoingElection) {
      return res.status(400).json({ msg: "No ongoing election in your state" });
    }

    // ✅ ensure election has name (if getOngoingElectionForState doesn't return full doc)
    // (safe fetch)
    const electionDoc =
      ongoingElection?.election_name
        ? ongoingElection
        : await ElectionSchema.findById(ongoingElection?._id || ongoingElection).select(
            "election_name election_type state year"
          );

    const electionName = String(electionDoc?.election_name || "").trim() || "Election";
    const electionType = electionDoc?.election_type || "";
    const electionState = electionDoc?.state || officerState;
    const electionYear = electionDoc?.year;

    // ✅ voter details
    const voter = await VoterSchema.findById(voterId).select(
      "userId epic_number state assembly_consistency lokhasabha_consistency"
    );
    if (!voter) return res.status(404).json({ msg: "Voter not found" });

    // ✅ fetch voter user (for name)
    const voterUserDoc = await UserSchema.findById(voter.userId).select("name email role").lean();
    const voterName = String(voterUserDoc?.name || "").trim() || "Voter";

    // state restriction
    const voterState = String(voter.state || "").trim().toLowerCase();
    if (voterState !== officerState) {
      return res.status(403).json({ msg: "You can report only your state voters" });
    }

    // eligibility check
    if (!isVoterEligibleForElection(voter, ongoingElection)) {
      return res.status(403).json({ msg: "This voter is not eligible for the ongoing election" });
    }

    // epic verify
    if (String(voter.epic_number).trim() !== String(epic_input).trim()) {
      return res.status(401).json({ msg: "EPIC number mismatch" });
    }

    const voterUserId = voter.userId;

    // voter already voted? (online or offline)
    const online = await VoteSchema.findOne({
      electionId: ongoingElection._id,
      voterUserId,
    }).select("_id").lean();

    const offline = await OfflineVoteSchema.findOne({
      electionId: ongoingElection._id,
      voterUserId,
    }).select("_id").lean();

    if (!online && !offline) {
      return res.status(409).json({
        msg: "Voter is still PENDING. Use 'Mark as Voted' instead.",
        vote_status: "PENDING",
      });
    }

    const reportReason = reason || "DOUBLE_VOTE_ATTEMPT";

    const report = await Report.create({
      electionId: ongoingElection._id,
      voterId: voter._id,
      voterUserId,
      officerUserId: officerUser._id,
      officerId: officer._id,
      state: officerState,
      epic_input: String(epic_input).trim(),
      reason: reportReason,
      note: note || "",
    });

    // ✅ ✅ ADMIN NOTIFICATION (Officer/Voter/Election names included)
    try {
      const electionLabel = `${electionName}${electionType ? ` (${electionType})` : ""} - ${electionState}${electionYear ? ` ${electionYear}` : ""}`;

      await notifyAllAdmins({
        type: "OFFICER_REPORTED_VOTER",
        title: "Voter Report Submitted",
        message: `${officerName} reported ${voterName} in ${electionLabel}. Reason: ${reportReason}.`,
        meta: {
          electionId: ongoingElection._id,
          reportId: report._id,

          voterId: voter._id,
          voterUserId: voter.userId,
          voterName,

          officerUserId: officerUser._id,
          officerName,

          // ✅ extra election meta (optional)
          election_name: electionName,
          election_type: electionType,
          election_state: electionState,
          election_year: electionYear,

          redirect: {
            path: "/admin/reports",
            screen: "REPORTS",
            open: "report_details",
            focusField: "reason",
            highlight: ["reason", "note", "epic_input"],
          },
        },
      });
    } catch (nErr) {
      console.log("Admin notification failed:", nErr?.message);
    }

    return res.status(201).json({
      msg: "Report sent to admin",
      reportId: report._id,
      status: report.status,
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ msg: "Already reported by you for this election" });
    }
    return res.status(500).json({ error: err.message });
  }
}







// adminkk polling officer report adicha votere details and reason kananulla function and action edukkam(block/unblock)



// export async function ADMIN_GET_ALL_REPORTS(req, res) {
//   try {
//     const admin = req.user;
//     if (!admin || admin.role !== "Admin") {
//       return res.status(403).json({ msg: "Not an admin" });
//     }

//     const reports = await Report.find()
//       .sort({ createdAt: -1 })
//       .populate({ path: "electionId", select: "election_name election_type state year" })
//       .populate({ path: "voterUserId", select: "name email phone_number isActive blockedAt blockReason" })
//       .populate({ path: "officerUserId", select: "name email phone_number" })
//       .lean();

//     return res.status(200).json({
//       count: reports.length,
//       reports: reports.map((r) => ({
//         reportId: r._id,
//         status: r.status,
//         reason: r.reason,
//         note: r.note,
//         createdAt: r.createdAt,

//         election: r.electionId ? {
//           id: r.electionId._id,
//           election_name: r.electionId.election_name,
//           election_type: r.electionId.election_type,
//           state: r.electionId.state,
//           year: r.electionId.year,
//         } : null,

//         voter: r.voterUserId ? {
//           userId: r.voterUserId._id,
//           name: r.voterUserId.name,
//           email: r.voterUserId.email,
//           phone_number: r.voterUserId.phone_number,
//           isActive: r.voterUserId.isActive,
//           blockedAt: r.voterUserId.blockedAt,
//           blockReason: r.voterUserId.blockReason,
//         } : null,

//         officer: r.officerUserId ? {
//           userId: r.officerUserId._id,
//           name: r.officerUserId.name,
//           email: r.officerUserId.email,
//           phone_number: r.officerUserId.phone_number,
//         } : null,
//       })),
//     });
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// }

















export async function ADMIN_GET_ALL_REPORTS(req, res) {
  try {
    const admin = req.user;
    if (!admin || admin.role !== "Admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const { status, onlyOpen, q } = req.query;

    const filter = {};

    // 🔴 onlyOpen overrides status tab
    if (String(onlyOpen || "").toLowerCase() === "true") {
      filter.status = "OPEN";
    } else if (status && ["OPEN", "CLOSED"].includes(String(status).toUpperCase())) {
      filter.status = String(status).toUpperCase();
    }

    const reports = await Report.find(filter)
      .sort({ createdAt: -1 })
      .populate({ path: "electionId", select: "election_name election_type state year" })
      .populate({ path: "voterUserId", select: "name email phone_number isActive blockedAt blockReason" })
      .populate({ path: "officerUserId", select: "name email phone_number" })
      .lean();

    // 🔵 search (server-side, after populate)
    let finalReports = reports;
    const query = String(q || "").trim().toLowerCase();
    if (query) {
      finalReports = reports.filter((r) => {
        const voter = r?.voterUserId || {};
        const officer = r?.officerUserId || {};
        const election = r?.electionId || {};

        const hay = [
          r?.reason,
          r?.note,
          r?.status,

          voter?.name,
          voter?.email,
          voter?.phone_number,

          officer?.name,
          officer?.email,
          officer?.phone_number,

          election?.election_name,
          election?.election_type,
          election?.state,
          election?.year,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        return hay.includes(query);
      });
    }

    return res.status(200).json({
      count: finalReports.length,
      reports: finalReports.map((r) => ({
        reportId: r._id,
        status: r.status,
        reason: r.reason,
        note: r.note,
        createdAt: r.createdAt,

        election: r.electionId
          ? {
              id: r.electionId._id,
              election_name: r.electionId.election_name,
              election_type: r.electionId.election_type,
              state: r.electionId.state,
              year: r.electionId.year,
            }
          : null,

        voter: r.voterUserId
          ? {
              userId: r.voterUserId._id,
              name: r.voterUserId.name,
              email: r.voterUserId.email,
              phone_number: r.voterUserId.phone_number,
              isActive: r.voterUserId.isActive,
              blockedAt: r.voterUserId.blockedAt,
              blockReason: r.voterUserId.blockReason,
            }
          : null,

        officer: r.officerUserId
          ? {
              userId: r.officerUserId._id,
              name: r.officerUserId.name,
              email: r.officerUserId.email,
              phone_number: r.officerUserId.phone_number,
            }
          : null,
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}


















export async function ADMIN_GET_OPEN_REPORTS_COUNT(req, res) {
  try {
    const admin = req.user;
    if (!admin || admin.role !== "Admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const openCount = await Report.countDocuments({ status: "OPEN" });
    return res.status(200).json({ openCount });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}












// oru election kazhinjal returning officer kk aa election malsaricha candidate n ethra vote labhichu enn ariyan


export function isElectionCompletedIST(election) {
  if (!election) return false;
  const now = DateTime.now().setZone("Asia/Kolkata");
  const { end } = getElectionWindowIST(election);
  return now > end; // ✅ completed if current time > end
}








export async function RO_GET_ASSIGNED_ELECTION_RESULTS(req, res) {
  try {
    const user = req.user;

    const role = String(user?.role || "").toLowerCase();
    if (!user || role !== "returning officer") {
      return res.status(403).json({ msg: "Not a returning officer" });
    }

    const { electionId } = req.params;

    const election = await ElectionSchema.findById(electionId).lean();
    if (!election) return res.status(404).json({ msg: "Election not found" });

    // ✅ Check this RO is assigned to this election (ACTIVE assignment only)
    const assignment = await ReturningOfficerAssignment.findOne({
      roUserId: user._id,
      electionId: election._id,
      status: "ACTIVE",
    }).lean();

    if (!assignment) {
      return res.status(403).json({ msg: "You are not assigned to this election" });
    }

    // ✅ No live results
    if (!isElectionCompletedIST(election)) {
      return res.status(403).json({ msg: "Results available only after election is completed" });
    }

    // ✅ Candidates added by THIS RO for this election
    const candidates = await CandidateSchema.find({
      electionId: election._id,
      createdByRoUserId: user._id,
    })
      .select(
        "candidate_name candidate_email candidate_id_number party_name party_symbol constituency_type assembly_constituency_name loksabha_constituency_name ward state"
      )
      .lean();

    const candidateIds = candidates.map((c) => c._id);

    // if RO didn't add any candidates
    if (candidateIds.length === 0) {
      return res.status(200).json({
        election: {
          electionId: election._id,
          election_name: election.election_name,
          election_type: election.election_type,
          state: election.state,
          year: election.year,
        },
        assignment: {
          id: assignment._id,
          status: assignment.status,
          approves_for: assignment.approves_for,
          state: assignment.state,
          assembly_constituency_name: assignment.assembly_constituency_name || null,
          loksabha_constituency_name: assignment.loksabha_constituency_name || null,
          ward: assignment.ward || null,
        },
        total_votes_counted: 0,
        candidates_count: 0,
        results: [],
        msg: "No candidates found for this RO in this election",
      });
    }

    // ✅ Count votes ONLY for these candidateIds
    const voteCounts = await VoteSchema.aggregate([
      {
        $match: {
          electionId: election._id,
          candidateId: { $in: candidateIds },
        },
      },
      { $group: { _id: "$candidateId", votes: { $sum: 1 } } },
    ]);

    const countMap = new Map(voteCounts.map((v) => [String(v._id), v.votes]));

    const results = candidates
      .map((c) => ({
        candidateId: c._id,
        candidate_name: c.candidate_name,
        candidate_email: c.candidate_email,
        candidate_id_number: c.candidate_id_number,

        party_name: c.party_name,
        party_symbol: c.party_symbol,

        constituency_type: c.constituency_type,
        assembly_constituency_name: c.assembly_constituency_name || null,
        loksabha_constituency_name: c.loksabha_constituency_name || null,
        ward: c.ward || null,
        state: c.state,

        votes_received: countMap.get(String(c._id)) || 0,
      }))
      .sort((a, b) => b.votes_received - a.votes_received);

    const totalVotes = results.reduce((s, r) => s + r.votes_received, 0);

    return res.status(200).json({
      election: {
        electionId: election._id,
        election_name: election.election_name,
        election_type: election.election_type,
        state: election.state,
        year: election.year,
      },
      assignment: {
        id: assignment._id,
        status: assignment.status,
        approves_for: assignment.approves_for,
        state: assignment.state,
        assembly_constituency_name: assignment.assembly_constituency_name || null,
        loksabha_constituency_name: assignment.loksabha_constituency_name || null,
        ward: assignment.ward || null,
      },
      total_votes_counted: totalVotes,
      candidates_count: results.length,
      results,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}















//adminkk ongoing or upcoming or completed elections kananulla api




export function getElectionStatusIST(election) {
  const now = DateTime.now().setZone("Asia/Kolkata");
  const { start, end } = getElectionWindowIST(election);

  if (now < start) return "UPCOMING";
  if (now > end) return "COMPLETED";
  // between start/end
  if (election.isPaused === true) return "PAUSED"; // optional (ongoing but paused)
  return "ONGOING";
}



function requireAdmin(req, res) {
  const role = String(req.user?.role || "").toLowerCase();
  if (!req.user || role !== "admin") {
    res.status(403).json({ msg: "Not an admin" });
    return false;
  }
  return true;
}

function mapElection(e) {
  return {
    id: e._id,
    election_name: e.election_name,
    election_type: e.election_type,
    state: e.state,
    year: e.year,
    start_date: e.start_date,
    end_date: e.end_date,
    start_time: e.start_time,
    end_time: e.end_time,
    isPaused: e.isPaused,
    createdAt: e.createdAt,
    status: getElectionStatusIST(e) // UPCOMING / ONGOING / PAUSED / COMPLETED
  };
}

export async function ADMIN_GET_UPCOMING_ELECTIONS(req, res) {
  try {
    if (!requireAdmin(req, res)) return;

    const elections = await ElectionSchema.find().sort({ createdAt: -1 }).lean();
    const data = elections
      .filter(e => getElectionStatusIST(e) === "UPCOMING")
      .map(mapElection);

    return res.status(200).json({ count: data.length, data });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

// export async function ADMIN_GET_ONGOING_ELECTIONS(req, res) {
//   try {
//     if (!requireAdmin(req, res)) return;

//     const elections = await ElectionSchema.find().sort({ createdAt: -1 }).lean();
//     const data = elections
//       .filter(e => getElectionStatusIST(e) === "ONGOING" || getElectionStatusIST(e) === "PAUSED")
//       .map(mapElection);

//     return res.status(200).json({ count: data.length, data });
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// }














// assumes you already have:
// - requireAdmin(req,res)
// - getElectionStatusIST(e)
// - mapElection(e)

export async function ADMIN_GET_ONGOING_ELECTIONS(req, res) {
  try {
    if (!requireAdmin(req, res)) return;

    const elections = await ElectionSchema.find().sort({ createdAt: -1 }).lean();

    const ongoingOrPaused = elections.filter(
      (e) => getElectionStatusIST(e) === "ONGOING" || getElectionStatusIST(e) === "PAUSED"
    );

    // ✅ create notification for ONGOING elections (idempotent)
    const ongoing = ongoingOrPaused.filter((e) => getElectionStatusIST(e) === "ONGOING");

    for (const e of ongoing) {
      // ✅ avoid duplicate: same type + same electionId
      const already = await NotificationSchema.findOne({
        type: "ELECTION_ONGOING",
        "meta.electionId": e._id,
      }).select("_id").lean();

      if (!already) {
        const electionLabel = `${e.election_name} (${e.election_type}) - ${e.state}${e.year ? " " + e.year : ""}`;

        try {
          await notifyAllAdmins({
            type: "ELECTION_ONGOING",
            title: "Election Ongoing",
            message: `Election is now ONGOING: ${electionLabel}`,
            meta: {
              electionId: e._id,
              election_name: e.election_name,
              election_type: e.election_type,
              election_state: e.state,
              election_year: e.year,
              redirect: {
                path: `/admin/elections/${e._id}`, // change to your UI route
                screen: "ELECTION_DETAILS",
                open: "election_details",
                focusField: "status",
                highlight: ["status", "start_date", "start_time", "end_date", "end_time"],
              },
            },
          });
        } catch (nErr) {
          console.log("Admin ongoing election notification failed:", nErr?.message);
        }
      }
    }

    const data = ongoingOrPaused.map(mapElection);

    return res.status(200).json({ count: data.length, data });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}










export async function ADMIN_GET_COMPLETED_ELECTIONS(req, res) {
  try {
    if (!requireAdmin(req, res)) return;

    const elections = await ElectionSchema.find().sort({ createdAt: -1 }).lean();
    const data = elections
      .filter(e => getElectionStatusIST(e) === "COMPLETED")
      .map(mapElection);

    return res.status(200).json({ count: data.length, data });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}






// export async function RO_GET_COMPLETED_ELECTIONS(req, res) {
//   try {
//     if (!requirero(req, res)) return;

//     const elections = await ElectionSchema.find().sort({ createdAt: -1 }).lean();
//     const data = elections
//       .filter(e => getElectionStatusIST(e) === "COMPLETED")
//       .map(mapElection);

//     return res.status(200).json({ count: data.length, data });
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// }






//adminkk oru election le candidate ne mathram kananulla api


export async function ADMIN_GET_CANDIDATES_BY_ELECTION(req, res) {
  try {
    const admin = req.user;
    if (!admin || String(admin.role).toLowerCase() !== "admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const { electionId } = req.params;

    const candidates = await CandidateSchema.find({ electionId })
      .select(
        "candidate_name candidate_email candidate_id_number party_name party_symbol state constituency_type assembly_constituency_name loksabha_constituency_name ward createdByRoUserId createdAt"
      )
      .populate({
        path: "createdByRoUserId",
        select: "name email phone_number role -_id",
      })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      electionId,
      count: candidates.length,
      candidates: candidates.map((c) => ({
        id: c._id,
        candidate_name: c.candidate_name,
        candidate_email: c.candidate_email,
        candidate_id_number: c.candidate_id_number,

        party_name: c.party_name,
        party_symbol: c.party_symbol,

        state: c.state,
        constituency_type: c.constituency_type,
        assembly_constituency_name: c.assembly_constituency_name || null,
        loksabha_constituency_name: c.loksabha_constituency_name || null,
        ward: c.ward || null,

        createdByRO: c.createdByRoUserId || null,
        created_at: c.createdAt || null,
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}




//adminkk oru single electionleekk assign cheytha returning officers ne mathram kananulla api


export async function ADMIN_GET_ASSIGNED_RO_BY_ELECTION(req, res) {
  try {
    const admin = req.user;
    if (!admin || String(admin.role).toLowerCase() !== "admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const { electionId } = req.params;

    const assignments = await ReturningOfficerAssignment.find({ electionId })
      .select(
        "roUserId electionId status approves_for state assembly_constituency_name loksabha_constituency_name ward createdAt"
      )
      .populate({
        path: "roUserId",
        select: "name email phone_number role isVerified isActive blockedAt blockReason photo",
      })
      .sort({ createdAt: -1 })
      .lean();

    // some apps store RO user only. If you have Officer schema too, we can populate that later.
    return res.status(200).json({
      electionId,
      count: assignments.length,
      returning_officers: assignments.map((a) => ({
        assignmentId: a._id,

        status: a.status, // ACTIVE / EXPIRED / REVOKED
        approves_for: a.approves_for, // ASSEMBLY / LOKSABHA
        state: a.state,

        assembly_constituency_name: a.assembly_constituency_name || null,
        loksabha_constituency_name: a.loksabha_constituency_name || null,
        ward: a.ward || null,

        ro: a.roUserId
          ? {
            userId: a.roUserId._id,
            name: a.roUserId.name || null,
            email: a.roUserId.email || null,
            phone_number: a.roUserId.phone_number || null,
            role: a.roUserId.role || null,

            isVerified: a.roUserId.isVerified ?? null,
            isActive: a.roUserId.isActive ?? null,
            blockedAt: a.roUserId.blockedAt || null,
            blockReason: a.roUserId.blockReason || null,
            photo: a.roUserId.photo || null,
          }
          : null,

        assigned_at: a.createdAt || null,
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}











//adminkk oru single ellection l malsaricha ooroo candidates num ethra vote labhichu enn ariyanulla api



export async function ADMIN_GET_ELECTION_VOTE_COUNTS(req, res) {
  try {
    const admin = req.user;

    // 🔐 admin check
    if (!admin || String(admin.role).toLowerCase() !== "admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const { electionId } = req.params;

    // ✅ validate ObjectId
    if (!mongoose.Types.ObjectId.isValid(electionId)) {
      return res.status(400).json({ msg: "Invalid electionId" });
    }

    const electionObjectId = new mongoose.Types.ObjectId(electionId);

    // ===============================
    // 1️⃣ Get all candidates in election
    // ===============================
    const candidates = await CandidateSchema.find({ electionId: electionObjectId })
      .select(
        "candidate_name candidate_email candidate_id_number party_name party_symbol state constituency_type assembly_constituency_name loksabha_constituency_name ward createdByRoUserId"
      )
      .populate({
        path: "createdByRoUserId",
        select: "name email phone_number role -_id",
      })
      .lean();

    if (candidates.length === 0) {
      return res.status(200).json({
        electionId,
        total_votes: 0,
        candidates_count: 0,
        results: [],
        msg: "No candidates found for this election",
      });
    }

    const candidateIds = candidates.map((c) => c._id);

    // ===============================
    // 2️⃣ Aggregate vote count
    // ===============================
    const voteCounts = await VoteSchema.aggregate([
      {
        $match: {
          electionId: electionObjectId,
          candidateId: { $in: candidateIds },
        },
      },
      {
        $group: {
          _id: "$candidateId",
          votes: { $sum: 1 },
        },
      },
    ]);

    const voteMap = new Map(voteCounts.map((v) => [String(v._id), v.votes]));

    // ===============================
    // 3️⃣ Merge candidate + votes
    // ===============================
    const results = candidates
      .map((c) => ({
        candidateId: c._id,
        candidate_name: c.candidate_name,
        candidate_email: c.candidate_email,
        candidate_id_number: c.candidate_id_number,

        party_name: c.party_name,
        party_symbol: c.party_symbol,

        state: c.state,
        constituency_type: c.constituency_type,
        assembly_constituency_name: c.assembly_constituency_name || null,
        loksabha_constituency_name: c.loksabha_constituency_name || null,
        ward: c.ward || null,

        createdByRO: c.createdByRoUserId || null,

        votes_received: voteMap.get(String(c._id)) || 0,
      }))
      .sort((a, b) => b.votes_received - a.votes_received);

    const totalVotes = results.reduce((sum, r) => sum + r.votes_received, 0);

    // ===============================
    // 4️⃣ Final response
    // ===============================
    return res.status(200).json({
      electionId,
      total_votes: totalVotes,
      candidates_count: results.length,
      results,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}







//adminkk oru election puse and resume cheyyanulla function


export async function ADMIN_PAUSE_ELECTION(req, res) {
  try {
    const admin = req.user;
    if (!admin || String(admin.role).toLowerCase() !== "admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const { electionId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(electionId)) {
      return res.status(400).json({ msg: "Invalid electionId" });
    }

    const election = await ElectionSchema.findById(electionId);
    if (!election) return res.status(404).json({ msg: "Election not found" });

    if (election.isPaused === true) {
      return res.status(400).json({ msg: "Election already paused" });
    }

    election.isPaused = true;
    await election.save();

    // ✅ notify voters
    await notifyAllVotersInState({
      state: election.state,
      type: "ELECTION_PAUSED",
      title: "Election Paused",
      message: `${election.election_name} has been paused by admin.`,
      meta: {
        electionId: election._id,
        redirect: { path: "/voter/dashboard", open: "", highlight: [] },
      },
    });

    // ✅ notify polling officers
    await notifyAllPollingOfficersInState({
      state: election.state,
      type: "ELECTION_PAUSED",
      title: "Election Paused",
      message: `${election.election_name} has been paused by admin.`,
      meta: {
        electionId: election._id,
        redirect: { path: "/officer/dashboard", open: "", highlight: [] },
      },
    });

    return res.status(200).json({
      msg: "Election paused successfully",
      electionId: election._id,
      isPaused: election.isPaused,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}







export async function ADMIN_RESUME_ELECTION(req, res) {
  try {
    const admin = req.user;
    if (!admin || String(admin.role).toLowerCase() !== "admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const { electionId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(electionId)) {
      return res.status(400).json({ msg: "Invalid electionId" });
    }

    const election = await ElectionSchema.findById(electionId);
    if (!election) return res.status(404).json({ msg: "Election not found" });

    if (election.isPaused === false) {
      return res.status(400).json({ msg: "Election already running" });
    }

    election.isPaused = false;
    await election.save();

    // ✅ notify voters
    await notifyAllVotersInState({
      state: election.state,
      type: "ELECTION_RESUMED",
      title: "Election Resumed",
      message: `${election.election_name} has been resumed by admin.`,
      meta: {
        electionId: election._id,
        redirect: { path: "/voter/dashboard", open: "", highlight: [] },
      },
    });

    // ✅ notify polling officers
    await notifyAllPollingOfficersInState({
      state: election.state,
      type: "ELECTION_RESUMED",
      title: "Election Resumed",
      message: `${election.election_name} has been resumed by admin.`,
      meta: {
        electionId: election._id,
        redirect: { path: "/officer/dashboard", open: "", highlight: [] },
      },
    });

    return res.status(200).json({
      msg: "Election resumed successfully",
      electionId: election._id,
      isPaused: election.isPaused,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}





async function notifyAllVotersInState({ state, type, title, message, meta }) {
  const clean = String(state || "").trim();
  if (!clean) return { created: 0 };

  // ✅ case-insensitive match
  const voters = await VoterSchema.find({
    state: { $regex: `^${clean}$`, $options: "i" },
  }).select("userId").lean();

  const userIds = voters.map((v) => v.userId).filter(Boolean);

  if (!userIds.length) return { created: 0 };

  const docs = userIds.map((uid) => ({
    userId: uid,
    type,
    title,
    message,
    meta: meta || {},
    isRead: false,
    readAt: null,
  }));

  await NotificationSchema.insertMany(docs, { ordered: false });

  return { created: docs.length };
}












//adminkk oru election puse aanoo enn ariyanulla function

export async function ADMIN_GET_ELECTION_PAUSE_STATUS(req, res) {
  try {
    const admin = req.user;

    if (!admin || String(admin.role).toLowerCase() !== "admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const { electionId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(electionId)) {
      return res.status(400).json({ msg: "Invalid electionId" });
    }

    const election = await ElectionSchema.findById(electionId).select(
      "election_name isPaused start_date end_date"
    );

    if (!election) {
      return res.status(404).json({ msg: "Election not found" });
    }

    return res.status(200).json({
      electionId: election._id,
      election_name: election.election_name,
      isPaused: election.isPaused,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}





//oru voter kk oru election l vote cheyyan vendi aa voter kodtha face voter detailsle face nood exactly equal aayirikkanam equal aayaal otp send cheyyunnu aa otp kodthal vote cheyyan kazhiyum


export async function sendOtpToVoter({ channel, otp, email, phone }) {
  if (channel === "sms") {
    if (!phone) throw new Error("Phone number not found");
    await sendOtpSms(phone, otp);
    return;
  }
  if (!email) throw new Error("Email not found");
  await sendOtpMail(email, otp);
}






function generate4DigitOtp() {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

// Support both: filePath OR base64 stored
function normalizeStoredPhoto(voterPhoto) {
  if (!voterPhoto) return null;

  // if already data URL base64
  if (String(voterPhoto).startsWith("data:image/")) return voterPhoto;

  // else treat as file name/path
  // If voter.photo = "photo1.jpg" => you store in uploads/
  // If voter.photo already contains "uploads/.." keep it
  if (String(voterPhoto).includes("uploads/")) return `${process.cwd()}/${voterPhoto}`;
  return `${process.cwd()}/uploads/${voterPhoto}`;
}

export async function VOTE_AUTH_START(req, res) {
  try {
    const user = req.user;
    if (!user || String(user.role).toLowerCase() !== "voter") {
      return res.status(403).json({ msg: "Not a voter" });
    }

    const { electionId, liveImageBase64, channel = "email" } = req.body;

    if (!mongoose.Types.ObjectId.isValid(electionId)) {
      return res.status(400).json({ msg: "Invalid electionId" });
    }
    if (!liveImageBase64 || !String(liveImageBase64).startsWith("data:image/")) {
      return res.status(400).json({ msg: "liveImageBase64 required (data:image/...;base64,...)" });
    }

    // user active?
    const dbUser = await UserSchema.findById(user._id)
      .select("isActive email phone_number name")
      .lean();

    if (!dbUser || dbUser.isActive === false) {
      return res.status(403).json({ msg: "Account blocked by admin" });
    }

    // election
    const election = await ElectionSchema.findById(electionId).lean();
    if (!election) return res.status(404).json({ msg: "Election not found" });

    const status = CALCULATEELECTIONSTATUS(election);
    if (status !== "ONGOING") {
      return res.status(400).json({ msg: "Election is not ongoing", election_status: status });
    }
    if (election.isPaused === true) {
      return res.status(400).json({ msg: "Election is paused by admin", election_status: "PAUSED" });
    }

    // voter reference photo
    const voter = await VoterSchema.findOne({ userId: user._id })
      .select("photo details_verified")
      .lean();

    if (!voter || voter.details_verified !== true) {
      return res.status(403).json({ msg: "Voter details not verified" });
    }
    if (!voter.photo) {
      return res.status(400).json({ msg: "Reference photo not found in voter profile" });
    }

    // find ACTIVE session
    let session = await VoteAuthSessionSchema.findOne({
      voterUserId: user._id,
      electionId: election._id,
      status: "ACTIVE",
    });

    // throttle otp resend
    const now = new Date();
    if (session?.lastOtpSentAt) {
      const diffMs = now - new Date(session.lastOtpSentAt);
      if (diffMs < 60 * 1000) {
        return res.status(429).json({ msg: "Please wait before requesting OTP again (60s)" });
      }
    }

    // ✅ FACE COMPARE
    const storedImage = normalizeStoredPhoto(voter.photo);
    const faceOk = await compareFaces({
      storedImage,
      liveImage: liveImageBase64,
    });

    if (!faceOk) {
      return res.status(401).json({ msg: "Face mismatch. Verification failed." });
    }

    // otp
    const otp = generate4DigitOtp();
    const otpHash = await bcrypt.hash(otp, 10);
    const otpExpiresAt = new Date(Date.now() + 2 * 60 * 1000); // 2 min
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);   // session 10 min

    if (!session) {
      session = await VoteAuthSessionSchema.create({
        voterUserId: user._id,
        electionId: election._id,
        status: "ACTIVE",
        faceVerified: true,
        faceVerifiedAt: new Date(),
        otpHash,
        otpExpiresAt,
        otpVerified: false,
        otpAttempts: 0,
        resendCount: 1,
        lastOtpSentAt: new Date(),
        expiresAt,
      });
    } else {
      session.faceVerified = true;
      session.faceVerifiedAt = new Date();
      session.otpHash = otpHash;
      session.otpExpiresAt = otpExpiresAt;
      session.otpVerified = false;
      session.otpVerifiedAt = null;
      session.otpAttempts = 0;
      session.resendCount = (session.resendCount || 0) + 1;
      session.lastOtpSentAt = new Date();
      session.expiresAt = expiresAt;
      await session.save();
    }

    await sendOtpToVoter({
      channel,
      otp,
      email: dbUser.email,
      phone: dbUser.phone_number,
    });

    return res.status(200).json({
      msg: "Face verified. OTP sent.",
      electionId: election._id,
      authSessionId: session._id,
      otp_expires_in_seconds: 120,
      session_expires_in_seconds: 600,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}



function pickOtpChannels({ requested, email, phone }) {
  const hasEmail = Boolean(String(email || "").trim());
  const hasPhone = Boolean(String(phone || "").trim());

  const req = String(requested || "auto").toLowerCase().trim();

  // explicit
  if (req === "email") {
    return {
      channelsToSend: hasEmail ? ["email"] : [],
      resolvedChannelLabel: "email",
    };
  }
  if (req === "phone") {
    return {
      channelsToSend: hasPhone ? ["phone"] : [],
      resolvedChannelLabel: "phone",
    };
  }
  if (req === "both") {
    const list = [];
    if (hasEmail) list.push("email");
    if (hasPhone) list.push("phone");
    return {
      channelsToSend: list,
      resolvedChannelLabel: list.length === 2 ? "email & phone" : list[0] || "none",
    };
  }

  // ✅ auto (default)
  // if both exist, send both; else whichever exists
  const list = [];
  if (hasEmail) list.push("email");
  if (hasPhone) list.push("phone");

  return {
    channelsToSend: list,
    resolvedChannelLabel: list.length === 2 ? "email & phone" : list[0] || "none",
  };
}



//face match aayaal voter nde contact leekk otp verum ath verify cheyyanuklla function



export async function VOTE_AUTH_VERIFY_OTP(req, res) {
  try {
    const user = req.user;
    if (!user || String(user.role).toLowerCase() !== "voter") {
      return res.status(403).json({ msg: "Not a voter" });
    }

    const { authSessionId, otp } = req.body;
    if (!authSessionId || !otp) {
      return res.status(400).json({ msg: "authSessionId and otp required" });
    }

    if (!mongoose.Types.ObjectId.isValid(authSessionId)) {
      return res.status(400).json({ msg: "Invalid authSessionId" });
    }

    const session = await VoteAuthSessionSchema.findById(authSessionId);
    if (!session) return res.status(404).json({ msg: "Auth session not found" });

    if (String(session.voterUserId) !== String(user._id)) {
      return res.status(403).json({ msg: "Not allowed" });
    }

    if (session.status !== "ACTIVE" || new Date() > new Date(session.expiresAt)) {
      session.status = "EXPIRED";
      await session.save().catch(() => {});
      return res.status(400).json({ msg: "Session expired. Start again." });
    }

    if (!session.faceVerified) return res.status(400).json({ msg: "Face not verified" });

    if (!session.otpHash || !session.otpExpiresAt) {
      return res.status(400).json({ msg: "OTP not generated. Start again." });
    }

    if (new Date() > new Date(session.otpExpiresAt)) {
      return res.status(400).json({ msg: "OTP expired. Start again." });
    }

    if ((session.otpAttempts || 0) >= (session.maxOtpAttempts || 5)) {
      session.status = "EXPIRED";
      await session.save();
      return res.status(429).json({ msg: "Too many OTP attempts. Start again." });
    }

    const ok = await bcrypt.compare(String(otp), session.otpHash);
    session.otpAttempts = (session.otpAttempts || 0) + 1;

    if (!ok) {
      await session.save();
      return res.status(401).json({ msg: "Invalid OTP" });
    }

    session.otpVerified = true;
    session.otpVerifiedAt = new Date();
    session.status = "VERIFIED";
    await session.save();

    return res.status(200).json({
      msg: "OTP verified. You can cast vote now.",
      electionId: session.electionId,
      verified: true,
      authSessionId: session._id,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}






//voter kk face match aayathin sesham mathram vote cast cheyyan ulla function









export async function VOTER_CAST_VOTE(req, res) {
  try {
    const user = req.user;
    if (!user || String(user.role).toLowerCase() !== "voter") {
      return res.status(403).json({ msg: "Not a voter" });
    }

    const { candidateId, authSessionId } = req.body;
    if (!candidateId) return res.status(400).json({ msg: "candidateId required" });
    if (!authSessionId) return res.status(400).json({ msg: "authSessionId required" });

    if (!mongoose.Types.ObjectId.isValid(candidateId) || !mongoose.Types.ObjectId.isValid(authSessionId)) {
      return res.status(400).json({ msg: "Invalid candidateId/authSessionId" });
    }

    // user active
    const dbUser = await UserSchema.findById(user._id).select("isActive name").lean();
    if (!dbUser || dbUser.isActive === false) {
      return res.status(403).json({ msg: "Account blocked by admin" });
    }

    // voter verified
    const voter = await VoterSchema.findOne({ userId: user._id })
      .select("state assembly_consistency lokhasabha_consistency details_verified")
      .lean();

    if (!voter || voter.details_verified !== true) {
      return res.status(403).json({ msg: "Voter details not verified" });
    }

    // candidate
    const candidate = await CandidateSchema.findById(candidateId).lean();
    if (!candidate) return res.status(404).json({ msg: "Candidate not found" });

    // election
    const election = await ElectionSchema.findById(candidate.electionId).lean();
    if (!election) return res.status(404).json({ msg: "Election not found" });

    const status = CALCULATEELECTIONSTATUS(election);
    if (status !== "ONGOING") {
      return res.status(400).json({ msg: "Election is not ongoing", election_status: status });
    }
    if (election.isPaused === true) {
      return res.status(400).json({ msg: "Election is paused by admin", election_status: "PAUSED" });
    }

    // ✅ check VERIFIED auth session
    const session = await VoteAuthSessionSchema.findById(authSessionId).lean();
    if (!session) return res.status(400).json({ msg: "Invalid auth session" });

    if (String(session.voterUserId) !== String(user._id)) {
      return res.status(403).json({ msg: "Auth session does not belong to this voter" });
    }

    if (String(session.electionId) !== String(election._id)) {
      return res.status(403).json({ msg: "Auth session is for a different election" });
    }

    if (session.status !== "VERIFIED" || session.otpVerified !== true || session.faceVerified !== true) {
      return res.status(403).json({ msg: "Vote auth not verified" });
    }

    // session expiry check
    if (new Date() > new Date(session.expiresAt)) {
      return res.status(400).json({ msg: "Auth session expired. Start again." });
    }

    // ✅ Already voted online/offline?
    const alreadyOnline = await VoteSchema.findOne({ voterUserId: user._id, electionId: election._id }).select("_id");
    const alreadyOffline = await OfflineVoteSchema.findOne({ voterUserId: user._id, electionId: election._id }).select("_id");

    if (alreadyOnline || alreadyOffline) {
      const cert = await VoteCertificate.findOne({ voterUserId: user._id, electionId: election._id })
        .select("certificateNo pdfUrl issuedAt");

      return res.status(409).json({
        msg: alreadyOffline ? "You already voted at polling station" : "You already voted",
        vote_status: "HAS_VOTED",
        voted_mode: alreadyOffline ? "OFFLINE" : "ONLINE",
        certificate: cert ? { certificateNo: cert.certificateNo, pdfUrl: cert.pdfUrl, issuedAt: cert.issuedAt } : null,
      });
    }

    // ✅ cast vote (online)
    const vote = await VoteSchema.create({
      voterUserId: user._id,
      electionId: election._id,
      candidateId: candidate._id,
      state: voter.state,
      constituency_type: candidate.constituency_type,
      castAt: new Date(),
    });

    // certificate
    const certificateNo = makeCertificateNo();
    const fileName = `${certificateNo}.pdf`;
    const pdfPath = path.join(process.cwd(), "uploads", "certificates", fileName);
    const pdfUrl = `${req.protocol}://${req.get("host")}/uploads/certificates/${fileName}`;

    await generateVoteCertificatePdf({
      outputPath: pdfPath,
      certificateNo,
      voterName: dbUser.name,
      issuedAt: new Date(),
      election_name: election.election_name,
      election_type: election.election_type,
      state: election.state,
      year: election.year,
    });

    const cert = await VoteCertificate.create({
      voterUserId: user._id,
      electionId: election._id,
      election_name: election.election_name,
      election_type: election.election_type,
      state: election.state,
      year: election.year,
      voteId: vote._id,
      certificateNo,
      pdfUrl,
    });

    // ✅ optional: expire auth session after successful vote (one-time)
    // await VoteAuthSession.updateOne({ _id: authSessionId }, { $set: { status: "EXPIRED" } });

    return res.status(201).json({
      msg: "Vote cast successfully",
      vote_status: "HAS_VOTED",
      voted_mode: "ONLINE",
      certificate: { certificateNo: cert.certificateNo, pdfUrl: cert.pdfUrl, issuedAt: cert.issuedAt },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}





/**
 * compareFaces
 * -------------
 * storedImage : voter profile photo (file path OR base64)
 * liveImage   : webcam captured image (base64 data URL)
 *
 * return: true  -> face matched
 *         false -> face not matched
 */
export async function compareFaces({ storedImage, liveImage }) {
  // 🔴 TEMPORARY (testing purpose)
  // Face always treated as matched
  return true;

  /*
  ===============================
  🔐 PRODUCTION OPTIONS (later)
  ===============================

  OPTION 1: AWS Rekognition (BEST)
  OPTION 2: face-api-node (heavy)
  OPTION 3: Python DeepFace microservice

  For now DO NOT add any code here.
  */
}












/////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

//real face match anno nokkan ee function venam but ippo ubayogikkunnilla

// import { RekognitionClient, CompareFacesCommand } from "@aws-sdk/client-rekognition";


// const client = new RekognitionClient({
//   region: "ap-south-1",
//   credentials: {
//     accessKeyId: process.env.AWS_ACCESS_KEY,
//     secretAccessKey: process.env.AWS_SECRET_KEY,
//   },
// });

// export async function compareFaces({ storedImage, liveImage }) {
//   // storedImage = file path
//   const sourceBytes = fs.readFileSync(storedImage);

//   // liveImage = base64 dataURL
//   const base64 = liveImage.split(",")[1];
//   const targetBytes = Buffer.from(base64, "base64");

//   const command = new CompareFacesCommand({
//     SourceImage: { Bytes: sourceBytes },
//     TargetImage: { Bytes: targetBytes },
//     SimilarityThreshold: 90,
//   });

//   const response = await client.send(command);

//   return response.FaceMatches && response.FaceMatches.length > 0;
// }

////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////







//adminkk blocked users ne kananulla api 


// export async function ADMIN_GET_BLOCKED_USERS(req, res) {
//   try {
//     const admin = req.user;
//     const role = String(admin?.role || "").toLowerCase();

//     if (!admin || role !== "admin") {
//       return res.status(403).json({ msg: "Not an admin" });
//     }

//     // optional filters
//     const { role: filterRole, q } = req.query;

//     const query = {
//       isActive: false, // ✅ only blocked users
//     };

//     if (filterRole) {
//       query.role = String(filterRole).trim().toLowerCase();
//     }

//     // search by name/email/phone (optional)
//     if (q) {
//       const search = String(q).trim();
//       query.$or = [
//         { name: { $regex: search, $options: "i" } },
//         { email: { $regex: search, $options: "i" } },
//         { phone_number: { $regex: search, $options: "i" } },
//       ];
//     }

//     const users = await UserSchema.find(query)
//       .select("name email phone_number role isActive blockedAt blockReason blockedBy")
//       .populate({ path: "blockedBy", select: "name email role" })
//       .sort({ blockedAt: -1 });

//     return res.status(200).json({
//       count: users.length,
//       blocked_users: users.map((u) => ({
//         userId: u._id,
//         name: u.name || null,
//         email: u.email || null,
//         phone_number: u.phone_number || null,
//         role: u.role || null,

//         isActive: u.isActive,
//         blockedAt: u.blockedAt || null,
//         blockReason: u.blockReason || "",

//         blockedBy: u.blockedBy
//           ? {
//               name: u.blockedBy.name,
//               email: u.blockedBy.email,
//               role: u.blockedBy.role,
//             }
//           : null,
//       })),
//     });
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// }






// Requesthandler.js (or wherever you keep handlers)


export async function ADMIN_GET_BLOCKED_USERS(req, res) {
  try {
    const admin = req.user;
    const role = String(admin?.role || "").toLowerCase().trim();

    if (!admin || role !== "admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const { role: filterRole, q } = req.query;

    const query = { isActive: false };

    if (filterRole) {
      query.role = String(filterRole).trim().toLowerCase();
    }

    if (q) {
      const search = String(q).trim();
      query.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { phone_number: { $regex: search, $options: "i" } },
      ];
    }

    const users = await UserSchema.find(query)
      .select("name email phone_number role isActive blockedAt blockedBy blockReason")
      .populate({ path: "blockedBy", select: "name email role" })
      .sort({ blockedAt: -1 });

    // ✅ collect ids by role
    const voterIds = [];
    const officerIds = [];
    const roIds = [];

    for (const u of users) {
      const r = String(u.role || "").toLowerCase().trim();
      if (r === "voter") voterIds.push(u._id);
      else if (r === "polling officer") officerIds.push(u._id);
      else if (r === "returning officer") roIds.push(u._id);
    }

    // ✅ fetch photos in bulk (fast)
    const [voterDocs, officerDocs, roDocs] = await Promise.all([
      voterIds.length
        ? VoterSchema.find({ userId: { $in: voterIds } }).select("userId photo")
        : [],
      officerIds.length
        ? OfficerSchema.find({ userId: { $in: officerIds } }).select("userId photo")
        : [],
      roIds.length
        ? ReturningOfficerSchema.find({ userId: { $in: roIds } }).select("userId photo")
        : [],
    ]);

    const photoMap = new Map(); // userId -> photo
    voterDocs.forEach((d) => photoMap.set(String(d.userId), d.photo || ""));
    officerDocs.forEach((d) => photoMap.set(String(d.userId), d.photo || ""));
    roDocs.forEach((d) => photoMap.set(String(d.userId), d.photo || ""));

    return res.status(200).json({
      count: users.length,
      blocked_users: users.map((u) => ({
        userId: u._id,
        name: u.name || null,
        email: u.email || null,
        phone_number: u.phone_number || null,
        role: u.role || null,

        photo: photoMap.get(String(u._id)) || "", // ✅ HERE

        isActive: u.isActive,
        blockedAt: u.blockedAt || null,
        blockReason: u.blockReason || "",

        blockedBy: u.blockedBy
          ? {
              name: u.blockedBy.name,
              email: u.blockedBy.email,
              role: u.blockedBy.role,
            }
          : null,
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}










//adminkk single blocked usersne kananulla api


// ✅ Admin: Get single blocked user details by userId
// export async function ADMIN_GET_SINGLE_BLOCKED_USER(req, res) {
//   try {
//     const admin = req.user;
//     const role = String(admin?.role || "").toLowerCase().trim();

//     if (!admin || role !== "admin") {
//       return res.status(403).json({ msg: "Not an admin" });
//     }

//     const { id } = req.params; // userId

//     const user = await UserSchema.findById(id)
//       .select("name email phone_number role isActive blockedAt blockReason blockedBy")
//       .populate({ path: "blockedBy", select: "name email role" });

//     if (!user) {
//       return res.status(404).json({ msg: "User not found" });
//     }

//     // ✅ ensure user is blocked
//     if (user.isActive !== false) {
//       return res.status(400).json({ msg: "User is not blocked" });
//     }

//     return res.status(200).json({
//       userId: user._id,
//       name: user.name || null,
//       email: user.email || null,
//       phone_number: user.phone_number || null,
//       role: user.role || null,

//       isActive: user.isActive,
//       blockedAt: user.blockedAt || null,
//       blockReason: user.blockReason || "",

//       blockedBy: user.blockedBy
//         ? {
//             name: user.blockedBy.name,
//             email: user.blockedBy.email,
//             role: user.blockedBy.role,
//           }
//         : null,
//     });
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// }












export async function ADMIN_GET_SINGLE_BLOCKED_USER(req, res) {
  try {
    const admin = req.user;
    const role = String(admin?.role || "").toLowerCase().trim();

    if (!admin || role !== "admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const { id } = req.params;

    const user = await UserSchema.findById(id)
      .select("name email phone_number role isActive blockedAt blockReason blockedBy")
      .populate({ path: "blockedBy", select: "name email role" });

    if (!user) return res.status(404).json({ msg: "User not found" });

    if (user.isActive !== false) {
      return res.status(400).json({ msg: "User is not blocked" });
    }

    // ✅ role based photo fetch
    const r = String(user.role || "").toLowerCase().trim();
    let photo = "";

    if (r === "voter") {
      const d = await VoterSchema.findOne({ userId: user._id }).select("photo");
      photo = d?.photo || "";
    } else if (r === "polling officer") {
      const d = await OfficerSchema.findOne({ userId: user._id }).select("photo");
      photo = d?.photo || "";
    } else if (r === "returning officer") {
      const d = await ReturningOfficerSchema.findOne({ userId: user._id }).select("photo");
      photo = d?.photo || "";
    }

    return res.status(200).json({
      userId: user._id,
      name: user.name || null,
      email: user.email || null,
      phone_number: user.phone_number || null,
      role: user.role || null,

      photo, // ✅ HERE

      isActive: user.isActive,
      blockedAt: user.blockedAt || null,
      blockReason: user.blockReason || "",

      blockedBy: user.blockedBy
        ? {
            name: user.blockedBy.name,
            email: user.blockedBy.email,
            role: user.blockedBy.role,
          }
        : null,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}










//oru user kk aa user nde role anusarich notification chellanum athread cheyyanumulla api 

export default async function createNotification({
  userId,
  type,
  title,
  message,
  meta = {},
}) {
  return await NotificationSchema.create({
    userId,
    type,
    title,
    message,
    meta: meta || {},
    isRead: false,
    createdAt: new Date(),
  });
}










///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////





//userkk notification chellanulla api

export async function GET_MY_NOTIFICATIONS(req, res) {
  try {
    const user = req.user;
    const { unreadOnly, page = 1, limit = 20 } = req.query;

    const q = { userId: user._id };
    if (unreadOnly === "true") q.isRead = false;

    const skip = (Number(page) - 1) * Number(limit);

    const items = await NotificationSchema.find(q)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean();

    const unreadCount = await NotificationSchema.countDocuments({
      userId: user._id,
      isRead: false,
    });

    return res.status(200).json({
      page: Number(page),
      limit: Number(limit),
      unreadCount,
      count: items.length,
      notifications: items.map((n) => ({
        id: n._id,
        title: n.title,
        message: n.message,
        type: n.type,
        isRead: n.isRead,
        createdAt: n.createdAt,
        meta: n.meta || {}, // ✅ UNCOMMENT / ADD THIS
      })),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}


























export async function OPEN_NOTIFICATION(req, res) {
  try {
    const user = req.user;
    const { id } = req.params;

    const notif = await NotificationSchema.findOne({ _id: id, userId: user._id });
    if (!notif) return res.status(404).json({ msg: "Notification not found" });

    if (!notif.isRead) {
      notif.isRead = true;
      notif.readAt = new Date();
      await notif.save();
    }

    return res.status(200).json({
      msg: "Notification opened",
      notification: {
        id: notif._id,
        title: notif.title,
        message: notif.message,
        type: notif.type,
        isRead: notif.isRead,
        readAt: notif.readAt,
        createdAt: notif.createdAt,
        meta: notif.meta || {}, // ✅ keep meta
      },
      redirect: notif.meta?.redirect || null, // ✅ frontend uses this
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}





export async function MARK_ALL_NOTIFICATIONS_READ(req, res) {
  try {
    const user = req.user;

    await NotificationSchema.updateMany(
      { userId: user._id, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );

    return res.status(200).json({ msg: "All notifications marked as read" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}








// export async function GET_MY_NOTIFICATIONS(req, res) {
//   try {
//     const user = req.user;
//     const { unreadOnly, page = 1, limit = 20 } = req.query;

//     const q = { userId: user._id };

//     if (unreadOnly === "true") q.isRead = false;

//     const skip = (Number(page) - 1) * Number(limit);

//     const items = await NotificationSchema.find(q)
//       .sort({ createdAt: -1 })
//       .skip(skip)
//       .limit(Number(limit))
//       .lean();

//     const unreadCount = await NotificationSchema.countDocuments({
//       userId: user._id,
//       isRead: false,
//     });

//     return res.status(200).json({
//       page: Number(page),
//       limit: Number(limit),
//       unreadCount,
//       count: items.length,
//       notifications: items.map((n) => ({
//         id: n._id,
//         title: n.title,
//         message: n.message,
//         type: n.type,
//         isRead: n.isRead,
//         createdAt: n.createdAt,
//         meta: n.meta || {},   // keep meta
//       })),
//     });

//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// }






// export async function OPEN_NOTIFICATION(req, res) {
//   try {

//     const user = req.user;
//     const { id } = req.params;

//     const notif = await NotificationSchema.findOne({
//       _id: id,
//       userId: user._id,
//     });

//     if (!notif) {
//       return res.status(404).json({ msg: "Notification not found" });
//     }

//     if (!notif.isRead) {
//       notif.isRead = true;
//       notif.readAt = new Date();
//       await notif.save();
//     }

//     return res.status(200).json({
//       msg: "Notification opened",
//       notification: {
//         id: notif._id,
//         title: notif.title,
//         message: notif.message,
//         type: notif.type,
//         isRead: notif.isRead,
//         readAt: notif.readAt,
//         createdAt: notif.createdAt,
//         meta: notif.meta || {},
//       },
//       redirect: notif.meta?.redirect || null,
//     });

//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// }






// export async function MARK_ALL_NOTIFICATIONS_READ(req, res) {
//   try {

//     const user = req.user;

//     await NotificationSchema.updateMany(
//       { userId: user._id, isRead: false },
//       { $set: { isRead: true, readAt: new Date() } }
//     );

//     return res.status(200).json({
//       msg: "All notifications marked as read",
//     });

//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// }








//oru userkk name update cheyyanulla api

export async function USER_UPDATE_MY_NAME(req, res) {
  try {
    const me = req.user; // auth middleware sets this
    if (!me?._id) return res.status(401).json({ msg: "Unauthorized" });

    const { name } = req.body;

    const newName = String(name || "").trim();

    if (!newName) return res.status(400).json({ msg: "Name is required" });
    if (newName.length < 3) return res.status(400).json({ msg: "Name must be at least 3 characters" });
    if (newName.length > 80) return res.status(400).json({ msg: "Name must be max 80 characters" });

    // ✅ update user name (only for logged-in user)
    const oldUser = await UserSchema.findById(me._id).select("name").lean();
    if (!oldUser) return res.status(404).json({ msg: "User not found" });

    await UserSchema.updateOne({ _id: me._id }, { $set: { name: newName } });

    return res.status(200).json({
      msg: "Name updated successfully",
      oldName: oldUser.name,
      newName,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}






function drawSeal(doc, cx, cy, r) {
  doc.save();

  // Outer ring
  doc
    .circle(cx, cy, r)
    .lineWidth(2)
    .stroke("#111827");

  // Inner ring
  doc
    .circle(cx, cy, r - 8)
    .lineWidth(1)
    .stroke("#6b7280");

  // Small dots around (like official seal)
  const dots = 24;
  for (let i = 0; i < dots; i++) {
    const ang = (Math.PI * 2 * i) / dots;
    const dx = cx + Math.cos(ang) * (r - 4);
    const dy = cy + Math.sin(ang) * (r - 4);
    doc.circle(dx, dy, 1.2).fill("#111827");
  }

  // Center emblem (simple star + lines)
  doc
    .font("Helvetica-Bold")
    .fontSize(14)
    .fillColor("#111827")
    .text("★", cx - 7, cy - 10);

  // Horizontal divider lines inside seal
  doc
    .moveTo(cx - (r - 18), cy + 12)
    .lineTo(cx + (r - 18), cy + 12)
    .lineWidth(1)
    .stroke("#9ca3af");

  // Text inside seal
  doc
    .font("Helvetica-Bold")
    .fontSize(7)
    .fillColor("#111827")
    .text("ELECTION", cx - 18, cy + 16, { width: 36, align: "center" });

  doc
    .font("Helvetica")
    .fontSize(6)
    .fillColor("#374151")
    .text("COMMISSION", cx - 22, cy + 25, { width: 44, align: "center" });

  doc.restore();
}










//voterkk oru election le candidate ne mathram kanan

export async function VOTER_GET_ELECTION_CANDIDATES_BY_ELECTION_ID(req, res) {
  try {
    const user = req.user;

    if (!user || String(user.role).toLowerCase() !== "voter") {
      return res.status(403).json({ msg: "Not a voter" });
    }

    const { electionId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(electionId)) {
      return res.status(400).json({ msg: "Invalid electionId" });
    }

    // ✅ user active + otp verified
    const dbUser = await UserSchema.findById(user._id).select("isActive isVerified").lean();
    if (!dbUser || dbUser.isActive === false) {
      return res.status(403).json({ msg: "Account blocked by admin" });
    }
    if (dbUser.isVerified !== true) {
      return res.status(403).json({ msg: "OTP not verified" });
    }

    // ✅ voter details verified
    const voter = await VoterSchema.findOne({ userId: user._id })
      .select("state assembly_consistency lokhasabha_consistency ward details_verified")
      .lean();

    if (!voter) return res.status(404).json({ msg: "Voter details not found" });
    if (voter.details_verified !== true) {
      return res.status(403).json({ msg: "Please confirm voter details to view candidates" });
    }

    const election = await ElectionSchema.findById(electionId).lean();
    if (!election) return res.status(404).json({ msg: "Election not found" });

    const voterState = String(voter.state || "").trim().toLowerCase();
    const electionState = String(election.state || "").trim().toLowerCase();
    if (!voterState || voterState !== electionState) {
      return res.status(403).json({ msg: "This election is not in your state" });
    }

    const status = CALCULATEELECTIONSTATUS(election);
    if (status !== "ONGOING") {
      return res.status(400).json({ msg: "Election is not ongoing", election_status: status });
    }
    if (election.isPaused === true) {
      return res.status(400).json({ msg: "Election is paused by admin", election_status: "PAUSED" });
    }

    // ✅ constituency type based on election
    const constituency_type = election.election_type === "ASSEMBLY_ELECTION" ? "ASSEMBLY" : "LOKSABHA";

    const assemblyName = String(voter.assembly_consistency || "").trim();
    const loksabhaName = String(voter.lokhasabha_consistency || "").trim();

    if (constituency_type === "ASSEMBLY" && !assemblyName) {
      return res.status(400).json({ msg: "Voter assembly_consistency missing" });
    }
    if (constituency_type === "LOKSABHA" && !loksabhaName) {
      return res.status(400).json({ msg: "Voter lokhasabha_consistency missing" });
    }

    const query = {
      electionId: election._id,
      state: electionState,
      constituency_type,
      ...(constituency_type === "ASSEMBLY"
        ? { assembly_constituency_name: assemblyName }
        : { loksabha_constituency_name: loksabhaName }),
    };

    const candidates = await CandidateSchema.find(query)
      .select(
        "candidate_name party_name party_symbol candidate_id_number constituency_type assembly_constituency_name loksabha_constituency_name ward"
      )
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      election: {
        electionId: election._id,
        election_name: election.election_name,
        election_type: election.election_type,
        state: election.state,
        year: election.year,
        status: "ONGOING",
      },
      scope: {
        constituency_type,
        constituency_name: constituency_type === "ASSEMBLY" ? assemblyName : loksabhaName,
      },
      total_candidates: candidates.length,
      candidates,
      msg: candidates.length === 0 ? "No candidates added for this election in your constituency" : "OK",
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}












//oru polling office allengil adminkk oru votere name,epic ,aadhaar number upayogich search cheyyanum state upayogich filter cheyyanum ulla api




export async function SEARCHVOTERS(req, res) {
  try {
    const q = (req.query.q || "").trim();         // optional: name/epic/aadhaar
    const state = (req.query.state || "").trim(); // state filter

    if (!state && !q) {
      return res.status(400).json({ message: "state അല്ലെങ്കിൽ q കൊടുക്കണം" });
    }

    const filter = {};
    if (state) filter.state = new RegExp(`^${escapeRegExp(state)}$`, "i");

    // optional q support (name OR epic OR aadhaar)
    if (q) {
      const users = await UserSchema.find({
        name: { $regex: escapeRegExp(q), $options: "i" },
      }).select("_id");

      const userIds = users.map((u) => u._id);

      filter.$or = [
        { epic_number: q },
        { aadhaar_number: q },
        ...(userIds.length ? [{ userId: { $in: userIds } }] : []),
      ];
    }

    // ✅ No limit, return all
    const voters = await VoterSchema.find(filter)
      .populate({ path: "userId", select: "name email phone_number role" })
      .sort({ createdAt: -1 });

    const results = voters.map((v) => ({
      _id: v._id,
      userId: v.userId?._id,
      name: v.userId?.name || "",
      epic_number: maskEpic(v.epic_number || ""),          // ✅ masked EPIC
      aadhaar_number: maskAadhaar(v.aadhaar_number || ""), // (already masked)
      state: v.state || "",
      district: v.district || "",
      ward: v.ward || "",
      details_verified: v.details_verified,
      createdAt: v.createdAt,
    }));

    return res.json({
      total: results.length,
      state: state || null,
      results,
    });
  } catch (err) {
    return res.status(500).json({ message: "Server error", error: err.message });
  }
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}










//oru polling officer kk upcoming ellections kananulla api


export async function GET_UPCOMING_ELECTIONS_for_polling_officer(req, res) {
  try {
    const user = req.user;

    if (!user || user.role !== "polling officer") {
      return res.status(403).json({ msg: "Not a polling officer" });
    }

    const officer = await OfficerSchema.findOne({ userId: user._id }).select("state");
    if (!officer || !officer.state) {
      return res.status(400).json({ msg: "State not found in officer details" });
    }

    const cleanState = String(officer.state).trim().toLowerCase();

    const elections = await ElectionSchema.find({ state: cleanState }).sort({ createdAt: -1 });

    const upcoming = elections
      .map((e) => ({ ...e.toObject(), status: CALCULATEELECTIONSTATUS(e) }))
      .filter((e) => e.status === "UPCOMING");

    return res.status(200).json(upcoming);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}








//notification helper



function norm(x) {
  return String(x || "").trim();
}



export async function notifyAllPollingOfficersInState({ state, type, title, message, meta }) {
  const st = norm(state);
  if (!st) return { created: 0 };

  const officers = await OfficerSchema.find({
    state: { $regex: `^${st}$`, $options: "i" },
  })
    .select("userId")
    .lean();

  const userIds = officers.map((o) => o.userId).filter(Boolean);
  if (!userIds.length) return { created: 0 };

  const docs = userIds.map((uid) => ({
    userId: uid,
    type,
    title,
    message,
    meta: meta || {},
    isRead: false,
    readAt: null,
  }));

  await NotificationSchema.insertMany(docs, { ordered: false });
  return { created: docs.length };
}









// oru adminkk polling officere personal code number and name anusarich search cheyyanum state upayogich filter cheyyanum ulla api

export async function SEARCHOFFICERS(req, res) {
  try {
    const q = (req.query.q || "").trim();               // optional: name / personal_code_number
    const state = (req.query.state || "").trim();       // optional: state
    const verified = (req.query.verified || "").trim(); // optional: "true" / "false"

    if (!state && !q) {
      return res.status(400).json({ message: "state അല്ലെങ്കിൽ q കൊടുക്കണം" });
    }

    const filter = {};

    // ✅ state filter (case-insensitive exact)
    if (state) {
      filter.state = new RegExp(`^${escapeRegExp(state)}$`, "i");
    }

    // ✅ verified filter
    if (verified === "true") filter.details_verified = true;
    if (verified === "false") filter.details_verified = false;

    // ✅ q search (User.name OR personal_code_number)
    if (q) {
      // 1) find users by name (partial)
      const users = await UserSchema.find({
        name: { $regex: escapeRegExp(q), $options: "i" },
      }).select("_id");

      const userIds = users.map((u) => u._id);

      // 2) build OR: personal code partial OR matched userIds
      filter.$or = [
        // personal code exact OR partial
        { personal_code_number: q },
        { personal_code_number: { $regex: escapeRegExp(q), $options: "i" } },

        // userIds from name search
        ...(userIds.length ? [{ userId: { $in: userIds } }] : []),
      ];
    }

    // ✅ No limit, return all
    const officers = await OfficerSchema.find(filter)
      .populate({ path: "userId", select: "name email phone_number role" })
      .sort({ createdAt: -1 });

    const results = officers.map((o) => ({
      _id: o._id,
      userId: o.userId?._id,
      name: o.userId?.name || "",

      // ✅ NO MASK
      personal_code_number: o.personal_code_number || "",

      state: o.state || "",
      block_name: o.block_name || "",
      polling_station: o.polling_station || "",

      details_verified: o.details_verified,
      createdAt: o.createdAt,
      updatedAt: o.updatedAt,
    }));

    return res.json({
      total: results.length,
      state: state || null,
      verified: verified || null,
      results,
    });
  } catch (err) {
    return res.status(500).json({ message: "Server error", error: err.message });
  }
}










//adminkk oru returning officere name idcard number enniva upayogich search cheyyanum state invited location upayogich filter cheyyanumulla api


export async function SEARCH_RETURNING_OFFICERS(req, res) {
  try {
    const q = (req.query.q || "").trim();                 // name OR returning_officer_id
    const state = (req.query.state || "").trim();         // assignment.state
    const location = (req.query.location || "").trim();   // assignment.invitedLocation
    const verified = (req.query.verified || "").trim();   // true/false (RO.details_verified)
    const status = (req.query.status || "").trim();       // ACTIVE/EXPIRED/REVOKED
    const approves_for = (req.query.approves_for || "").trim(); // ASSEMBLY/LOKSABHA
    const electionId = (req.query.electionId || "").trim();

    // ✅ at least one filter required
    if (!q && !state && !location && !verified && !status && !approves_for && !electionId) {
      return res.status(400).json({
        message: "q/state/location/verified/status/approves_for/electionId ഇവയിൽ ഒന്ന് എങ്കിലും കൊടുക്കണം",
      });
    }

    const qRegex = q ? new RegExp(escapeRegExp(q), "i") : null;

    // ✅ match RO collection
    const matchRO = {};
    if (verified === "true") matchRO.details_verified = true;
    if (verified === "false") matchRO.details_verified = false;

    // ✅ assignment filters
    const assignmentMatch = {};
    if (state) assignmentMatch.state = new RegExp(`^${escapeRegExp(state)}$`, "i");
    if (location) assignmentMatch.invitedLocation = new RegExp(escapeRegExp(location), "i");
    if (status) assignmentMatch.status = String(status).toUpperCase();
    if (approves_for) assignmentMatch.approves_for = String(approves_for).toUpperCase();

    if (electionId) {
      if (!mongoose.Types.ObjectId.isValid(electionId)) {
        return res.status(400).json({ message: "Invalid electionId" });
      }
      assignmentMatch.electionId = new mongoose.Types.ObjectId(electionId);
    }

    const pipeline = [
      { $match: matchRO },

      // ✅ join user for name
      {
        $lookup: {
          from: "users",
          localField: "userId",
          foreignField: "_id",
          as: "user",
        },
      },
      { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } },

      // ✅ search by returning_officer_id OR user.name
      ...(qRegex
        ? [
            {
              $match: {
                $or: [{ returning_officer_id: qRegex }, { "user.name": qRegex }],
              },
            },
          ]
        : []),

      // ✅ join assignments for this RO
      {
        $lookup: {
          from: "returningofficerassignments", // ⚠️ Compass-ൽ collection name verify ചെയ്യുക
          let: { roUserId: "$userId" },
          pipeline: [
            { $match: { $expr: { $eq: ["$roUserId", "$$roUserId"] } } },

            ...(Object.keys(assignmentMatch).length ? [{ $match: assignmentMatch }] : []),

            { $sort: { createdAt: -1 } },

            // optional election join
            {
              $lookup: {
                from: "elections",
                localField: "electionId",
                foreignField: "_id",
                as: "election",
              },
            },
            { $unwind: { path: "$election", preserveNullAndEmptyArrays: true } },

            {
              $project: {
                _id: 1,
                electionId: 1,
                "election.election_name": 1,
                "election.election_type": 1,
                "election.year": 1,
                state: 1,
                approves_for: 1,
                invitedLocation: 1,
                assembly_constituency_name: 1,
                loksabha_constituency_name: 1,
                ward: 1,
                status: 1,
                createdAt: 1,
              },
            },
          ],
          as: "assignments",
        },
      },

      // ✅ if assignment filter used, ensure matched assignment exists
      ...(Object.keys(assignmentMatch).length
        ? [{ $match: { "assignments.0": { $exists: true } } }]
        : []),

      // ✅ final output
      {
        $project: {
          _id: 1,
          userId: 1,
          returning_officer_id: 1,
          designation: 1,
          department: 1,
          gender: 1,
          date_of_birth: 1,
          age: 1,
          photo: 1,
          details_verified: 1,
          createdAt: 1,
          updatedAt: 1,

          user: {
            _id: "$user._id",
            name: "$user.name",
            email: "$user.email",
            phone_number: "$user.phone_number",
            role: "$user.role",
          },

          assignments: 1,
        },
      },

      { $sort: { createdAt: -1 } },
    ];

    const data = await ReturningOfficerSchema.aggregate(pipeline);

    return res.json({
      total: data.length,
      filters: {
        q: q || null,
        state: state || null,
        location: location || null,
        verified: verified || null,
        status: status || null,
        approves_for: approves_for || null,
        electionId: electionId || null,
      },
      results: data,
    });
  } catch (err) {
    return res.status(500).json({ message: "Server error", error: err.message });
  }
}







//ro kk oru single candidate nde ella detailsum ariyanulla api


export async function RO_GET_MY_SINGLE_CANDIDATE(req, res) {
  try {
    const user = req.user;

    // ✅ role check
    if (!user || user.role !== "returning officer") {
      return res.status(403).json({ msg: "Not a returning officer" });
    }

    const { candidateId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(candidateId)) {
      return res.status(400).json({ msg: "Invalid candidateId" });
    }

    // ✅ optional but recommended: ensure RO has ACTIVE assignment
    const assignment = await ReturningOfficerAssignment.findOne({
      roUserId: user._id,
      status: "ACTIVE",
    }).select("electionId approves_for assembly_constituency_name loksabha_constituency_name state invitedLocation");

    if (!assignment?.electionId) {
      return res.status(403).json({ msg: "No ACTIVE assignment found" });
    }

    // ✅ find candidate that belongs to this RO only
    const candidate = await CandidateSchema.findOne({
      _id: candidateId,
      createdByRoUserId: user._id,       // ✅ ownership restriction
      electionId: assignment.electionId, // ✅ same active election (extra safety)
    }).lean();

    if (!candidate) {
      return res.status(404).json({ msg: "Candidate not found" });
    }

    const election = await ElectionSchema.findById(candidate.electionId)
      .select("election_name election_type year state start_date end_date start_time end_time")
      .lean();

    return res.status(200).json({
      election: election
        ? {
            id: election._id,
            election_name: election.election_name,
            election_type: election.election_type,
            year: election.year,
            state: election.state,
            start_date: election.start_date,
            end_date: election.end_date,
            start_time: election.start_time,
            end_time: election.end_time,
          }
        : null,

      assignment_scope: {
        state: assignment.state,
        approves_for: assignment.approves_for,
        invitedLocation: assignment.invitedLocation,
        assembly_constituency_name: assignment.assembly_constituency_name || null,
        loksabha_constituency_name: assignment.loksabha_constituency_name || null,
      },

      candidate: {
        id: candidate._id,
        candidate_name: candidate.candidate_name,
        candidate_email: candidate.candidate_email,
        candidate_id_number: candidate.candidate_id_number,
        party_name: candidate.party_name,
        party_symbol: candidate.party_symbol,

        state: candidate.state,
        constituency_type: candidate.constituency_type,
        assembly_constituency_name: candidate.assembly_constituency_name || null,
        loksabha_constituency_name: candidate.loksabha_constituency_name || null,
        ward: candidate.ward || null,

        createdByRoUserId: candidate.createdByRoUserId,
        createdAt: candidate.createdAt,
        updatedAt: candidate.updatedAt,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}






//adminkk kk oru single candidate nde ella detailsum ariyanulla api


export async function ADMIN_GET_SINGLE_CANDIDATE(req, res) {
  try {
    const user = req.user;

    // ✅ only admin
    if (!user || user.role !== "Admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const { candidateId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(candidateId)) {
      return res.status(400).json({ msg: "Invalid candidateId" });
    }

    // ✅ fetch candidate + election + RO user
    const candidate = await CandidateSchema.findById(candidateId)
      .populate("electionId", "election_name election_type state year start_date end_date start_time end_time isPaused")
      .populate("createdByRoUserId", "name email phone_number role")
      .lean();

    if (!candidate) {
      return res.status(404).json({ msg: "Candidate not found" });
    }

    const election = candidate.electionId;

    return res.status(200).json({
      candidate: {
        id: candidate._id,
        candidate_name: candidate.candidate_name,
        candidate_email: candidate.candidate_email,
        candidate_id_number: candidate.candidate_id_number,
        party_name: candidate.party_name,
        party_symbol: candidate.party_symbol,
        ward: candidate.ward || "",

        state: candidate.state,
        constituency_type: candidate.constituency_type,
        assembly_constituency_name: candidate.assembly_constituency_name || "",
        loksabha_constituency_name: candidate.loksabha_constituency_name || "",

        createdAt: candidate.createdAt,
        updatedAt: candidate.updatedAt,
      },

      election: election
        ? {
            id: election._id,
            election_name: election.election_name,
            election_type: election.election_type,
            state: election.state,
            year: election.year,
            start_date: election.start_date,
            end_date: election.end_date,
            start_time: election.start_time,
            end_time: election.end_time,
            isPaused: election.isPaused,
            // ✅ status if you want
            status: typeof CALCULATEELECTIONSTATUS === "function" ? CALCULATEELECTIONSTATUS(election) : undefined,
          }
        : null,

      createdBy: candidate.createdByRoUserId
        ? {
            roUserId: candidate.createdByRoUserId._id,
            name: candidate.createdByRoUserId.name,
            email: candidate.createdByRoUserId.email,
            phone_number: candidate.createdByRoUserId.phone_number,
            role: candidate.createdByRoUserId.role,
          }
        : null,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}







//oru adminkk candidate ne name candidcate id upayogich search cheyyanum oru ellection l mathram malsarikkunna candidate allengil oru state l mathram malsarikkunaa candidate alllengil oru party upayogich filter cheyyanulla api


export async function ADMIN_SEARCH_CANDIDATES(req, res) {
  try {
    const user = req.user;

    // ✅ only admin
    if (!user || user.role !== "Admin") {
      return res.status(403).json({ msg: "Not an admin" });
    }

    const q = (req.query.q || "").trim();                 // candidate_name OR candidate_id_number
    const state = (req.query.state || "").trim();         // state filter
    const party = (req.query.party || "").trim();         // party filter
    const electionId = (req.query.electionId || "").trim(); // election filter

    // ✅ at least one
    if (!q && !state && !party && !electionId) {
      return res.status(400).json({
        msg: "q/state/party/electionId ഇവയിൽ ഒന്ന് എങ്കിലും കൊടുക്കണം",
      });
    }

    const filter = {};

    // ✅ electionId filter
    if (electionId) {
      if (!mongoose.Types.ObjectId.isValid(electionId)) {
        return res.status(400).json({ msg: "Invalid electionId" });
      }
      filter.electionId = new mongoose.Types.ObjectId(electionId);
    }

    // ✅ state filter (exact, case-insensitive)
    if (state) {
      const cleanState = String(state).trim().toLowerCase();
      filter.state = new RegExp(`^${escapeRegExp(cleanState)}$`, "i");
    }

    // ✅ party filter (partial, case-insensitive)
    if (party) {
      filter.party_name = new RegExp(escapeRegExp(party), "i");
    }

    // ✅ search by name OR candidate id number
    if (q) {
      const qRegex = new RegExp(escapeRegExp(q), "i");
      filter.$or = [{ candidate_name: qRegex }, { candidate_id_number: qRegex }];
    }

    const candidates = await CandidateSchema.find(filter)
      .populate("electionId", "election_name election_type state year") // optional but helpful
      .sort({ createdAt: -1 })
      .lean();

    const formatted = candidates.map((c) => ({
      candidate_id: c._id,
      candidate_name: c.candidate_name,
      candidate_email: c.candidate_email,
      candidate_id_number: c.candidate_id_number,
      party_name: c.party_name,
      party_symbol: c.party_symbol,
      ward: c.ward || "",

      state: c.state,
      constituency_type: c.constituency_type,
      constituency_name:
        c.constituency_type === "ASSEMBLY"
          ? c.assembly_constituency_name
          : c.loksabha_constituency_name,

      election: c.electionId
        ? {
            id: c.electionId._id,
            election_name: c.electionId.election_name,
            election_type: c.electionId.election_type,
            state: c.electionId.state,
            year: c.electionId.year,
          }
        : null,

      createdAt: c.createdAt,
    }));

    return res.status(200).json({
      total_candidates: formatted.length,
      filters: {
        q: q || null,
        state: state || null,
        party: party || null,
        electionId: electionId || null,
      },
      candidates: formatted,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}






// oru ro kk candidate ne name allengil id card number upayogich search cheyyanum allengil party name upayogich filter cheyyanumulla api




export async function RO_SEARCH_MY_CANDIDATES(req, res) {
  try {
    const user = req.user;

    // ✅ only returning officer
    if (!user || user.role !== "returning officer") {
      return res.status(403).json({ msg: "Not a returning officer" });
    }

    const q = (req.query.q || "").trim();         // candidate_name OR candidate_id_number
    const party = (req.query.party || "").trim(); // party_name filter

    if (!q && !party) {
      return res.status(400).json({ msg: "q അല്ലെങ്കിൽ party കൊടുക്കണം" });
    }

    // ✅ active assignment (scope)
    const assignment = await ReturningOfficerAssignment.findOne({
      roUserId: user._id,
      status: "ACTIVE",
    }).select("electionId");

    if (!assignment?.electionId) {
      return res.status(403).json({ msg: "No ACTIVE assignment found" });
    }

    const filter = {
      electionId: assignment.electionId,   // ✅ only current election
      createdByRoUserId: user._id,         // ✅ only my candidates
    };

    // ✅ party filter (partial)
    if (party) {
      filter.party_name = new RegExp(escapeRegExp(party), "i");
    }

    // ✅ q search (name OR id number)
    if (q) {
      const qRegex = new RegExp(escapeRegExp(q), "i");
      filter.$or = [
        { candidate_name: qRegex },
        { candidate_id_number: qRegex },
      ];
    }

    const candidates = await CandidateSchema.find(filter)
      .select(
        "candidate_name candidate_email candidate_id_number party_name party_symbol state constituency_type assembly_constituency_name loksabha_constituency_name ward createdAt"
      )
      .sort({ createdAt: -1 })
      .lean();

    const formatted = candidates.map((c) => ({
      candidate_id: c._id,
      candidate_name: c.candidate_name,
      candidate_email: c.candidate_email,
      candidate_id_number: c.candidate_id_number,
      party_name: c.party_name,
      party_symbol: c.party_symbol,
      ward: c.ward || "",
      state: c.state,
      constituency_type: c.constituency_type,
      constituency_name:
        c.constituency_type === "ASSEMBLY"
          ? (c.assembly_constituency_name || "")
          : (c.loksabha_constituency_name || ""),
      createdAt: c.createdAt,
    }));

    return res.status(200).json({
      total_candidates: formatted.length,
      filters: {
        q: q || null,
        party: party || null,
      },
      candidates: formatted,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}














// ✅ send notification to ALL admins (no state required)

export async function notifyAllAdmins({ type, title, message, meta }) {
  const admins = await UserSchema.find({
    role: "Admin",              // ⚠️ ensure your admin role is exactly "Admin"
    isActive: { $ne: false },
  }).select("_id").lean();

  if (!admins?.length) return { created: 0 };

  const docs = admins.map((a) => ({
    userId: a._id,
    type,
    title,
    message,
    meta: meta || {},
    isRead: false,
    readAt: null,
  }));

  await NotificationSchema.insertMany(docs, { ordered: false });
  return { created: docs.length };
}






















//oru ellection ongoing aayaal aa ellection nadakkunna state l ethra registerd voters undennum avaril ethra per online vote cheythuvennum ethraperude vote offline vote mark cheythuvennum ethra per vote cheyyan pending undennum ariyanulla api



// export const ADMIN_GET_ELECTION_STATS = async (req, res) => {
//   try {

//     const { electionId } = req.params;

//     // election check
//     const election = await ElectionSchema.findById(electionId);

//     if (!election) {
//       return res.status(404).json({
//         msg: "Election not found"
//       });
//     }

//     const state = election.state;

//     // total registered voters in that state
//     const totalRegisteredVoters = await VoterSchema.countDocuments({
//       state: state,
//       details_verified: true
//     });

//     // online votes
//     const onlineVotes = await VoteSchema.countDocuments({
//       electionId: electionId
//     });

//     // offline votes
//     const offlineVotes = await OfflineVoteSchema.countDocuments({
//       electionId: electionId
//     });

//     const totalVotes = onlineVotes + offlineVotes;

//     const pendingVotes = totalRegisteredVoters - totalVotes;

//     return res.status(200).json({
//       election: {
//         id: election._id,
//         election_name: election.election_name,
//         state: election.state,
//         election_type: election.election_type,
//         year: election.year
//       },

//       stats: {
//         total_registered_voters: totalRegisteredVoters,
//         online_votes: onlineVotes,
//         offline_votes: offlineVotes,
//         total_votes: totalVotes,
//         pending_voters: pendingVotes
//       }
//     });

//   } catch (error) {
//     return res.status(500).json({
//       error: error.message
//     });
//   }
// };









function toLowerSafe(x) {
  return String(x || "").trim().toLowerCase();
}

// ✅ shared: build voter filter consistently
function buildVoterFilter(election, verifiedOnly) {
  const electionState = toLowerSafe(election.state);
  if (!electionState) return { error: "Election state missing" };

  const voterFilter = { state: electionState };
  if (verifiedOnly) voterFilter.details_verified = true;

  return { voterFilter, electionState };
}

/**
 * ✅ API 1: Full stats (registered, online, offline, totalVotes, pending)
 * GET /api/admin/elections/:electionId/stats?verifiedOnly=true|false
 * default verifiedOnly = true
 */
export const ADMIN_GET_ELECTION_STATUS = async (req, res) => {
  try {
    const { electionId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(electionId)) {
      return res.status(400).json({ msg: "Invalid electionId" });
    }

    const election = await ElectionSchema.findById(electionId).lean();
    if (!election) return res.status(404).json({ msg: "Election not found" });

    // ✅ default TRUE (so it matches your old first API behavior)
    const verifiedOnly = String(req.query.verifiedOnly ?? "true") === "false";

    const { voterFilter, electionState, error } = buildVoterFilter(election, verifiedOnly);
    if (error) return res.status(400).json({ msg: error });

    const eId = new mongoose.Types.ObjectId(electionId);

    const [totalRegistered, onlineVotes, offlineVotes] = await Promise.all([
      VoterSchema.countDocuments(voterFilter),
      VoteSchema.countDocuments({ electionId: eId }),
      OfflineVoteSchema.countDocuments({ electionId: eId }),
    ]);

    const totalVotes = onlineVotes + offlineVotes;
    const pendingVoters = Math.max(0, totalRegistered - totalVotes);

    return res.status(200).json({
      election: {
        id: election._id,
        election_name: election.election_name,
        state: electionState,
        election_type: election.election_type,
        year: election.year,
        start_date: election.start_date,
        end_date: election.end_date,
        isPaused: !!election.isPaused,
        ongoing: isElectionOngoing(election),
      },
      filters: { verifiedOnly },
      stats: {
        total_registered_voters: totalRegistered,
        online_votes: onlineVotes,
        offline_votes: offlineVotes,
        total_votes: totalVotes,
        pending_voters: pendingVoters,
      },
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};









//oru election ongoing aayaal ooroo time peried lum ethra vote voters ethra vote cheythu enn adminkk graph mukena ariyanulla api



// GET /api/admin/elections/:electionId/online-votes-timeline?intervalMinutes=60&from=...&to=...
export const ADMIN_GET_ONLINE_VOTES_TIMELINE = async (req, res) => {
  try {
    const { electionId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(electionId)) {
      return res.status(400).json({ msg: "Invalid electionId" });
    }

    // interval minutes (default 60)
    const intervalMinutes = Math.max(5, Number(req.query.intervalMinutes || 60)); // min 5 minutes
    const intervalMs = intervalMinutes * 60 * 1000;

    // election
    const election = await ElectionSchema.findById(electionId).lean();
    if (!election) return res.status(404).json({ msg: "Election not found" });

    // range
    // allow override from/to via query, else use election start_date & end_date
    const from = req.query.from ? new Date(req.query.from) : new Date(election.start_date);
    const to = req.query.to ? new Date(req.query.to) : new Date(election.end_date);

    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      return res.status(400).json({ msg: "Invalid from/to date" });
    }

    if (from >= to) {
      return res.status(400).json({ msg: "from must be < to" });
    }

    // ✅ MongoDB aggregation: group votes into buckets (intervalMinutes)
    // This version does NOT require $dateTrunc (works in older Mongo too)
    const agg = await VoteSchema.aggregate([
      {
        $match: {
          electionId: new mongoose.Types.ObjectId(electionId),
          createdAt: { $gte: from, $lt: to },
        },
      },
      {
        $project: {
          // bucketStart = from + floor((createdAt-from)/intervalMs)*intervalMs
          bucketStart: {
            $toDate: {
              $add: [
                from.getTime(),
                {
                  $multiply: [
                    {
                      $floor: {
                        $divide: [
                          { $subtract: [{ $toLong: "$createdAt" }, from.getTime()] },
                          intervalMs,
                        ],
                      },
                    },
                    intervalMs,
                  ],
                },
              ],
            },
          },
        },
      },
      {
        $group: {
          _id: "$bucketStart",
          votes: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    // ✅ fill missing buckets (so chart line is smooth)
    const bucketMap = new Map();
    agg.forEach((x) => bucketMap.set(new Date(x._id).getTime(), x.votes));

    const points = [];
    let cursor = new Date(from);
    cursor.setSeconds(0, 0);

    // align cursor exactly to from (no rounding above; optional)
    let cumulative = 0;

    while (cursor < to) {
      const key = cursor.getTime();
      const votes = bucketMap.get(key) || 0;
      cumulative += votes;

      points.push({
        time: new Date(key).toISOString(), // frontend can format to local time
        votes,
        cumulative,
      });

      cursor = new Date(key + intervalMs);
    }

    return res.status(200).json({
      election: {
        id: election._id,
        election_name: election.election_name,
        state: election.state,
        election_type: election.election_type,
        year: election.year,
      },
      range: {
        from: from.toISOString(),
        to: to.toISOString(),
        intervalMinutes,
      },
      series: points,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};

















// export const ADMIN_GET_TOTAL_VOTES_TIMELINE = async (req, res) => {
//   try {
//     const { electionId } = req.params;

//     if (!mongoose.Types.ObjectId.isValid(electionId)) {
//       return res.status(400).json({ msg: "Invalid electionId" });
//     }

//     // interval minutes (default 60), minimum 5
//     const intervalMinutes = Math.max(5, Number(req.query.intervalMinutes || 60));
//     const intervalMs = intervalMinutes * 60 * 1000;

//     // election
//     const election = await ElectionSchema.findById(electionId).lean();
//     if (!election) return res.status(404).json({ msg: "Election not found" });

//     // range: query override else election start/end
//     const from = req.query.from ? new Date(req.query.from) : new Date(election.start_date);
//     const to = req.query.to ? new Date(req.query.to) : new Date(election.end_date);

//     if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
//       return res.status(400).json({ msg: "Invalid from/to date" });
//     }
//     if (from >= to) {
//       return res.status(400).json({ msg: "from must be < to" });
//     }

//     const electionObjId = new mongoose.Types.ObjectId(electionId);

//     /**
//      * Helper: bucket aggregation for a collection
//      * - dateField: which field to use for time (online: createdAt, offline: castAt with fallback createdAt)
//      */
//     const buildAgg = (timeExpr) => [
//       { $match: { electionId: electionObjId } },

//       // normalize vote time into "voteTime"
//       { $addFields: { voteTime: timeExpr } },

//       // filter time range
//       { $match: { voteTime: { $gte: from, $lt: to } } },

//       // bucketStart = from + floor((voteTime-from)/intervalMs)*intervalMs
//       {
//         $project: {
//           bucketStart: {
//             $toDate: {
//               $add: [
//                 from.getTime(),
//                 {
//                   $multiply: [
//                     {
//                       $floor: {
//                         $divide: [
//                           { $subtract: [{ $toLong: "$voteTime" }, from.getTime()] },
//                           intervalMs,
//                         ],
//                       },
//                     },
//                     intervalMs,
//                   ],
//                 },
//               ],
//             },
//           },
//         },
//       },
//       {
//         $group: {
//           _id: "$bucketStart",
//           votes: { $sum: 1 },
//         },
//       },
//       { $sort: { _id: 1 } },
//     ];

//     // ✅ Online aggregation (createdAt)
//     const onlineAggPromise = VoteSchema.aggregate(
//       buildAgg("$createdAt")
//     );

//     // ✅ Offline aggregation (use castAt if present else createdAt)
//     const offlineAggPromise = OfflineVoteSchema.aggregate(
//       buildAgg({ $ifNull: ["$castAt", "$createdAt"] })
//     );

//     const [onlineAgg, offlineAgg] = await Promise.all([onlineAggPromise, offlineAggPromise]);

//     // ✅ Merge bucket counts (online + offline)
//     const bucketMap = new Map(); // key: bucketTimeMs => totalVotes
//     const addToMap = (arr) => {
//       arr.forEach((x) => {
//         const key = new Date(x._id).getTime();
//         const prev = bucketMap.get(key) || 0;
//         bucketMap.set(key, prev + (x.votes || 0));
//       });
//     };

//     addToMap(onlineAgg);
//     addToMap(offlineAgg);

//     // ✅ Fill missing buckets and build series
//     const points = [];
//     let cursor = new Date(from);
//     cursor.setSeconds(0, 0); // keep it clean
//     let cumulative = 0;

//     while (cursor < to) {
//       const key = cursor.getTime();
//       const votes = bucketMap.get(key) || 0;
//       cumulative += votes;

//       points.push({
//         time: new Date(key).toISOString(), // frontend can show local time
//         votes, // ✅ total votes in this interval (online+offline)
//         cumulative, // ✅ cumulative total till this bucket
//       });

//       cursor = new Date(key + intervalMs);
//     }

//     return res.status(200).json({
//       election: {
//         id: election._id,
//         election_name: election.election_name,
//         state: election.state,
//         election_type: election.election_type,
//         year: election.year,
//       },
//       range: {
//         from: from.toISOString(),
//         to: to.toISOString(),
//         intervalMinutes,
//       },
//       series: points,
//     });
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// };















//oru ongoing ellection l aa ellection nadakkunna state anusarich aa ellection l ethraper vote cheythu ethra per pending undenn adminkk ariyanulla api



// helper: check if now is within election period and not paused
// function isElectionOngoing(election) {
//   const now = new Date();
//   const start = new Date(election.start_date);
//   const end = new Date(election.end_date);
//   return !election.isPaused && now >= start && now <= end;
// }

// GET /api/admin/elections/:electionId/voter-stats
// optional query: verifiedOnly=true/false (default false)
// export const ADMIN_GET_ELECTION_VOTER_STATS = async (req, res) => {
//   try {
//     const { electionId } = req.params;

//     if (!mongoose.Types.ObjectId.isValid(electionId)) {
//       return res.status(400).json({ msg: "Invalid electionId" });
//     }

//     const election = await ElectionSchema.findById(electionId).lean();
//     if (!election) return res.status(404).json({ msg: "Election not found" });

//     // ✅ optional: only verified voters
//     const verifiedOnly = String(req.query.verifiedOnly || "false") === "true";

//     const electionState = String(election.state || "").trim().toLowerCase();
//     if (!electionState) {
//       return res.status(400).json({ msg: "Election state missing" });
//     }

//     // ✅ registered voters in that state
//     const voterFilter = { state: electionState };
//     if (verifiedOnly) voterFilter.details_verified = true;

//     const totalRegistered = await VoterSchema.countDocuments(voterFilter);

//     // ✅ online votes count for this election
//     // assumes Vote has fields: electionId, createdAt
//     const onlineVoted = await VoteSchema.countDocuments({
//       electionId: new mongoose.Types.ObjectId(electionId),
//     });

//     // ✅ pending (online only)
//     const pending = Math.max(0, totalRegistered - onlineVoted);

//     return res.status(200).json({
//       election: {
//         id: election._id,
//         election_name: election.election_name,
//         state: electionState,
//         election_type: election.election_type,
//         year: election.year,
//         start_date: election.start_date,
//         end_date: election.end_date,
//         isPaused: !!election.isPaused,
//         ongoing: isElectionOngoing(election),
//       },
//       filters: {
//         verifiedOnly,
//       },
//       stats: {
//         totalRegisteredVoters: totalRegistered,
//         onlineVoted,
//         pending,
//       },
//     });
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// };














// function isElectionOngoing(election) {
//   const now = new Date();
//   const start = new Date(election.start_date);
//   const end = new Date(election.end_date);
//   return !election.isPaused && now >= start && now <= end;
// }

// // GET /api/admin/elections/:electionId/voter-stats
// // optional query: verifiedOnly=true/false (default false)
// export const ADMIN_GET_ELECTION_VOTER_STATS = async (req, res) => {
//   try {
//     const { electionId } = req.params;

//     if (!mongoose.Types.ObjectId.isValid(electionId)) {
//       return res.status(400).json({ msg: "Invalid electionId" });
//     }

//     const election = await ElectionSchema.findById(electionId).lean();
//     if (!election) return res.status(404).json({ msg: "Election not found" });

//     // ✅ optional: only verified voters
//     const verifiedOnly = String(req.query.verifiedOnly || "false") === "true";

//     const electionState = String(election.state || "").trim().toLowerCase();
//     if (!electionState) {
//       return res.status(400).json({ msg: "Election state missing" });
//     }

//     // ✅ registered voters in that state
//     const voterFilter = { state: electionState };
//     if (verifiedOnly) voterFilter.details_verified = true;

//     const totalRegistered = await VoterSchema.countDocuments(voterFilter);

//     // ✅ online votes count (website)
//     const onlineVoted = await VoteSchema.countDocuments({
//       electionId: new mongoose.Types.ObjectId(electionId),
//     });

//     // ✅ offline votes count (marked by officers)
//     const offlineVoted = await OfflineVoteSchema.countDocuments({
//       electionId: new mongoose.Types.ObjectId(electionId),
//     });

//     // ✅ total voted (online + offline)
//     const totalVoted = onlineVoted + offlineVoted;

//     // ✅ pending (registered - total voted)
//     const pending = Math.max(0, totalRegistered - totalVoted);

//     return res.status(200).json({
//       election: {
//         id: election._id,
//         election_name: election.election_name,
//         state: electionState,
//         election_type: election.election_type,
//         year: election.year,
//         start_date: election.start_date,
//         end_date: election.end_date,
//         isPaused: !!election.isPaused,
//         ongoing: isElectionOngoing(election),
//       },
//       filters: {
//         verifiedOnly,
//       },
//       stats: {
//         totalRegisteredVoters: totalRegistered,
//         onlineVoted,
//         offlineVoted,
//         totalVoted,
//         pending,
//       },
//     });
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// };




























function isElectionOngoing(election) {
  const now = new Date();
  const start = new Date(election.start_date);
  const end = new Date(election.end_date);
  return !election.isPaused && now >= start && now <= end;
}

// GET /api/admin/elections/:electionId/vote-status
// optional query: verifiedOnly=true/false (default false)
// export const ADMIN_GET_ELECTION_VOTE_STATUS = async (req, res) => {
//   try {
//     const { electionId } = req.params;

//     if (!mongoose.Types.ObjectId.isValid(electionId)) {
//       return res.status(400).json({ msg: "Invalid electionId" });
//     }

//     const election = await ElectionSchema.findById(electionId).lean();
//     if (!election) return res.status(404).json({ msg: "Election not found" });

//     const verifiedOnly = String(req.query.verifiedOnly || "false") === "true";

//     const electionState = String(election.state || "").trim().toLowerCase();
//     if (!electionState) {
//       return res.status(400).json({ msg: "Election state missing" });
//     }

//     // ✅ total registered voters in that state
//     const voterFilter = { state: electionState };
//     if (verifiedOnly) voterFilter.details_verified = true;

//     const totalRegistered = await VoterSchema.countDocuments(voterFilter);

//     // ✅ total voted = online + offline for this election
//     const [onlineCount, offlineCount] = await Promise.all([
//       VoteSchema.countDocuments({ electionId: new mongoose.Types.ObjectId(electionId) }),
//       OfflineVoteSchema.countDocuments({ electionId: new mongoose.Types.ObjectId(electionId) }),
//     ]);

//     const voted = onlineCount + offlineCount;
//     const pending = Math.max(0, totalRegistered - voted);

//     return res.status(200).json({
//       election: {
//         id: election._id,
//         election_name: election.election_name,
//         state: electionState,
//         election_type: election.election_type,
//         year: election.year,
//         start_date: election.start_date,
//         end_date: election.end_date,
//         isPaused: !!election.isPaused,
//         ongoing: isElectionOngoing(election),
//       },
//       filters: { verifiedOnly },
//       voteStatus: {
//         totalRegisteredVoters: totalRegistered,
//         voted,   // ✅ (online + offline)
//         pending, // ✅ (not voted yet)
//       },
//     });
//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// };



































export const ADMIN_GET_ELECTION_VOTE_STATUS = async (req, res) => {
  try {
    const { electionId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(electionId)) {
      return res.status(400).json({ msg: "Invalid electionId" });
    }

    const election = await ElectionSchema.findById(electionId).lean();
    if (!election) return res.status(404).json({ msg: "Election not found" });

    // ✅ default TRUE (fix mismatch)
    const verifiedOnly = String(req.query.verifiedOnly ?? "true") === "false";

    const { voterFilter, electionState, error } = buildVoterFilter(election, verifiedOnly);
    if (error) return res.status(400).json({ msg: error });

    const eId = new mongoose.Types.ObjectId(electionId);

    const [totalRegistered, onlineCount, offlineCount] = await Promise.all([
      VoterSchema.countDocuments(voterFilter),
      VoteSchema.countDocuments({ electionId: eId }),
      OfflineVoteSchema.countDocuments({ electionId: eId }),
    ]);

    const voted = onlineCount + offlineCount;
    const pending = Math.max(0, totalRegistered - voted);

    return res.status(200).json({
      election: {
        id: election._id,
        election_name: election.election_name,
        state: electionState,
        election_type: election.election_type,
        year: election.year,
        start_date: election.start_date,
        end_date: election.end_date,
        isPaused: !!election.isPaused,
        ongoing: isElectionOngoing(election),
      },
      filters: { verifiedOnly },
      voteStatus: {
        totalRegisteredVoters: totalRegistered,
        voted,
        pending,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};




























// export async function GET_COMPLETED_ELECTIONS_FOR_RO(req, res) {
//   try {
//     const user = req.user;

//     // ✅ Check role
//     if (!user || String(user.role || "").toLowerCase() !== "returning_officer") {
//       return res.status(403).json({ msg: "Not a Returning Officer" });
//     }

//     // ✅ Find RO details (adjust schema if needed)
//     const ro = await ROSchema.findOne({ userId: user._id }).select("state");
//     if (!ro?.state) {
//       return res.status(400).json({ msg: "State not found in RO details" });
//     }

//     const cleanState = String(ro.state).trim().toLowerCase();

//     // ✅ Get elections for that state
//     const elections = await ElectionSchema.find({ state: cleanState })
//       .sort({ createdAt: -1 });

//     // ✅ Filter COMPLETED elections
//     const completed = elections
//       .map((e) => ({
//         ...e.toObject(),
//         status: CALCULATEELECTIONSTATUS(e),
//       }))
//       .filter((e) => e.status === "COMPLETED");

//     return res.status(200).json(completed);

//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// }


















// export async function GET_COMPLETED_ELECTIONS_FOR_RO(req, res) {
//   try {
//     const user = req.user;

//     // ✅ FIXED ROLE CHECK
//     const role = String(user?.role || "").toLowerCase();

//     if (!user || role !== "returning officer") {
//       return res.status(403).json({ msg: "Not a Returning Officer" });
//     }

//     // ✅ Find RO details
//     const ro = await ReturningOfficerSchema.findOne({ userId: user._id }).select("state");
//     if (!ro?.state) {
//       return res.status(400).json({ msg: "State not found in RO details" });
//     }

//     const cleanState = String(ro.state).trim().toLowerCase();

//     // ✅ Fetch elections
//     const elections = await ElectionSchema.find({ state: cleanState })
//       .sort({ createdAt: -1 });

//     // ✅ Filter completed
//     const completed = elections
//       .map((e) => ({
//         ...e.toObject(),
//         status: CALCULATEELECTIONSTATUS(e),
//       }))
//       .filter((e) => e.status === "COMPLETED");

//     return res.status(200).json({
//       count: completed.length,
//       data: completed,
//     });

//   } catch (err) {
//     return res.status(500).json({ error: err.message });
//   }
// }






export async function GET_COMPLETED_ELECTIONS_FOR_RO(req, res) {
  try {
    const user = req.user;

    // ✅ Role check
    const role = String(user?.role || "").toLowerCase();
    if (!user || role !== "returning officer") {
      return res.status(403).json({ msg: "Not a returning officer" });
    }

    // ✅ Get ACTIVE assignments for this RO
    const assignments = await ReturningOfficerAssignment.find({
      roUserId: user._id,
      status: "ACTIVE",
    }).lean();

    if (!assignments.length) {
      return res.status(200).json({
        count: 0,
        data: [],
        msg: "No assigned elections",
      });
    }

    // ✅ Extract electionIds
    const electionIds = assignments.map((a) => a.electionId);

    // ✅ Fetch those elections
    const elections = await ElectionSchema.find({
      _id: { $in: electionIds },
    })
      .sort({ createdAt: -1 })
      .lean();

    // ✅ Filter COMPLETED
    const completed = elections
      .map((e) => ({
        ...e,
        status: CALCULATEELECTIONSTATUS(e),
      }))
      .filter((e) => e.status === "COMPLETED");

    return res.status(200).json({
      count: completed.length,
      data: completed,
    });

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}