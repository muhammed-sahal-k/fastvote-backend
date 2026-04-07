import { Router } from "express";
// import Auth from "./Middleware/Auth";
import * as rh from "./Requesthandler.js";
import Auth from "./Middleware/Auth.js";
import isAdmin from "./Middleware/Admin.js";
import isOfficer from "./Middleware/Officer.js"
import isVoter from "./Middleware/VoterAuth.js"
import isReturningOfficer from "./Middleware/RO.js"
import isAdminOrOfficer from "./Middleware/AdminorOfficer.js"
// import { uploadVoterPhoto } from "./Requesthandler.js"/////////////////////////////////////////////////////////////////////////


const router = Router()
router.route("/register").post(rh.REGISTER)
router.route("/verify-otp").post(rh.VERIFY_OTP)
router.route("/login_user").post(rh.LOGIN)
router.route("/add-admin-details").post(Auth, isAdmin, rh.ADD_ADMIN_DETAILS);////

router.route("/add-voter-details").post(Auth, isVoter, rh.ADD_VOTER_DETAILS);////
// router.route("/add-voter-details").post(Auth, isVoter, uploadVoterPhoto.single("photo"), rh.ADD_VOTER_DETAILS);
router.post("/confirm_voter_details", Auth, isVoter, rh.CONFIRM_VOTER_DETAILS);////details add cheythal nirbandhamayum ee api call cheyyanam
router.route("/addofficer-details").post(Auth, isOfficer, rh.ADD_OFFICER_DETAILS);////
router.post("/confirm_polling_officer_details", Auth, isOfficer, rh.CONFIRM_OFFICER_DETAILS);//details add cheythal nirbandhamayum ee api call cheyyanam

router.route("/change_password").put(Auth, rh.CHANGE_PASSWORD);
router.route("/get_details").get(Auth, isAdmin, rh.GETDETAILS)///////////////////////////////


router.route("/get_my_profile").get(Auth, rh.GET_MY_PROFILE)  ////////////////////////


router.route("/get_all_voters_details").get(Auth, isAdmin, rh.GET_ALL_VOTERS);//(admin only)
router.route("/get_single_voter_details/:id").get(Auth, isAdmin, rh.GET_SINGLE_VOTER_DETAILS_FOR_ADMIN);//(admin only)
router.route("/get_single_polling_officer_details/:id").get(Auth, isAdmin, rh.GET_SINGLE_OFFICER_DETAILS_FOR_ADMIN);//(admin only)

router.route("/get_all_voters_details_forpolingofficer").get(Auth, isOfficer, rh.GET_ALL_VOTER_forpollingofficer);//(poling officer only)
router.route("/get_single_voterdetails_for_polingofficer/:id").get(Auth, isOfficer, rh. GET_SINGLE_VOTER_DETAILS_FOR_OFFICER);//(poling officer only)

router.route("/get_all_pollingofficers_details").get(Auth, isAdmin, rh.GET_ALL_OFFICERS);//admin only
router.route("/get_my_own_voter_details").get(Auth, isVoter, rh.GET_OWN_VOTERDETAILS);//logined single voter only
router.route("/get_my_own_polling_officer_details").get(Auth, isOfficer, rh.GET_OWN_OFFICERDETAILS);//logined single polling officer only
router.route("/get_my_own_admin_details").get(Auth, isAdmin, rh.GET_OWN_ADMINDETAILS);//admin only

router.route("/get_my_own_voter_profile").get(Auth, isVoter, rh.GET_OWN_VOTERPROFILE)  //single voterkk avande profile kanan
router.route("/get_my_own_pollingofficer_profile").get(Auth, isOfficer, rh.GET_OWN_OFFICERPROFILE)  //single officer kk avande profile kanan
router.route("/get_my_own_admin_profile").get(Auth, isAdmin, rh.GET_OWN_ADMINPROFILE)  //admin kk avande profile kanan
router.route("/update_my_own_polling_officer_details").put(Auth, isOfficer, rh.UPDATE_OWN_POLLING_OFFICER_DETAILS)  //oru poling officer  kk details update or edit cheyyan
router.route("/update_my_own_voter_details").put(Auth, isVoter, rh.UPDATE_OWN_VOTER_DETAILS)  //oru voter kk details update or edit cheyyan
router.route("/update_my_own_admin_details").put(Auth, isAdmin, rh.UPDATE_OWN_ADMIN_DETAILS)  //Admin kk details update or edit cheyyan
//admin edit process
router.route("/voter_send_request_for_admin_details_edit").post(Auth, isVoter, rh.VOTER_SEND_EDIT_REQUEST)  //voterkk details edit cheyyan adminkk request aykkan
router.route("/get_admin_approve_or_reject_my_request").get(Auth, isVoter,  rh.GET_VOTER_ADMIN_UPDATE_STATUS)  //voterkk admin thande details edit cheythoo enn ariyan
router.post("/confirm_voter_details", Auth, isVoter, rh.CONFIRM_VOTER_DETAILS);////details admin edit cheythalum illengilum nirbandhamayum ee api call cheyyanam

router.route("/get_all_request_by_user").get(Auth, isAdmin,rh.ADMIN_GET_ALL_EDIT_REQUESTS_BY_USER)  //adminkk voters details edit cheyyan ayacha ella request kanan
router.route("/get_selected_voter_request/:id").get(Auth, isAdmin, rh.ADMIN_VIEW_SINGLE_EDIT_REQUEST_BY_VOTER)  //adminkk selected voter nde details aayittulla request kanan
router.route("/selected_voter_details_edit_reject_approve/:id/decision").patch(Auth, isAdmin, rh. ADMIN_DECIDE_EDIT_REQUEST_BY_VOTER)  //adminkk selected voter details approve cheyyanum edit cheyyanum

router.route("/polling_officer_send_request_for_admin_details_edit").post(Auth, isOfficer, rh.POLLING_OFFICER_SEND_EDIT_REQUEST)  //polling officerkk details edit cheyyan adminkk request aykkan

router.route("/get_selected_polling_officer_request/:id").get(Auth, isAdmin, rh.ADMIN_VIEW_SINGLE_EDIT_REQUEST_BY_POLLING_OFFICER)  //adminkk selected polling officer nde details aayittulla request kanan

router.route("/selected_polling_officer_details_edit_reject_approve/:id/decision").patch(Auth, isAdmin, rh. ADMIN_DECIDE_EDIT_REQUEST_BY_POLLING_OFFICER)  //adminkk selected polling officernde details approve cheyyanum edit cheyyanum
router.route("/get_admin_approve_or_reject_my_request_polling_officer").get(Auth, isOfficer,  rh.GET_POLLING_OFFICER_ADMIN_UPDATE_STATUS)  //polling officer kk admin thande details edit cheythoo enn ariyan
router.post("/confirm_polling_officer_details", Auth, isOfficer, rh.CONFIRM_OFFICER_DETAILS);//details admin edit cheythalum illengilum nirbandhamayum ee api call cheyyanam

router.route("/add_voter_register").post(Auth, isAdmin,rh.ADD_VOTER_BY_ADMIN_REGISTER)//adminkk voterne add cheyyanulla first step
router.route("/admin_verify-voter_otp").post(Auth, isAdmin,rh. ADMIN_VERIFY_OTP_FOR_ADD_VOTER)//adminkk voterne add cheyyanulla second step

router.route("/add_polling_officer_register").post(Auth, isAdmin,rh.ADD_POLLING_OFFICER_BY_ADMIN_REGISTER)//adminkk polling officer ne add cheyyanulla first step
router.route("/admin_verify-polling_officer_otp").post(Auth, isAdmin,rh.ADMIN_VERIFY_OTP_FOR_ADD_POLLING_OFFICER)//adminkk polling officer ne add cheyyanulla second step

router.route("/admin_blocked_user/:id/block").patch(Auth, isAdmin, rh.ADMIN_BLOCK_USER)//adminkk voterne allengil polling officer ne allengil returning officerne block cheyyan
router.route("/admin_unblocked_user/:id/unblock").patch(Auth, isAdmin, rh. ADMIN_UNBLOCK_USER)//adminkk voterne allengil polling officer ne unblock cheyyan

//returning officerkk invite link vazhi website l login and join aavanullath
router.route("/admin_invite_returning_officer").post(Auth, isAdmin, rh.ADMIN_INVITE_RETURNING_OFFICER)/// returning officer invite (admin only)
router.route("/returning_officer_invite_login").post(rh.VERIFY_RO_INVITE_AND_LOGIN)// invite link verify + auto-login (PUBLIC)
router.route("/add_returning_officer_details").post( Auth,isReturningOfficer, rh.ADD_RETURNING_OFFICER_DETAILS)// add returning officer details (RO only)

router.route("/confirm_returning_officer_details").post( Auth,isReturningOfficer, rh.CONFIRM_RETURNING_OFFICER_DETAILS)// confirm returning officer details (RO only)
router.route("/get_my_own_returning_officer_details").get( Auth, isReturningOfficer, rh.GET_OWN_RETURNING_OFFICER_DETAILS)// returning officer kk thande details kanan
router.route("/get_all_returning_officer_details").get( Auth, isAdmin, rh.ADMIN_GET_ALL_RETURNING_OFFICERS)// admin kk ella returning officer ndeyum details kanan details kanan

router.route("/get_my_own_returningofficer_profile").get(Auth, isReturningOfficer, rh.GET_OWN_RETURNING_OFFICER_PROFILE)  //single returning officer kk avande profile kanan


//election shedule crameekarikkan
router.route("/cerate_election_shedule").post( Auth, isAdmin, rh.ADD_ELECTION)  //single returning officer kk avande profile kanan
router.route("/get_all_election_admin").get(Auth, isAdmin, rh.GET_ALL_ELECTION_FOR_ADMIN)  //adminkk ella election um kanan 
router.route("/get_ongoing_elections_voter").get(Auth, isVoter, rh.GET_ONGOING_ELECTIONS_FOR_VOTER)  //voter kk ongoing ellection kanan 
router.route("/get_upcoming_elections_voter").get(Auth, isVoter, rh.GET_UPCOMING_ELECTIONS_FOR_VOTER)  //voter kk upcoming ellection kanan 
router.route("/get_ongoing_ellection_for_polling_officer").get(Auth, isOfficer, rh.GET_ONGOING_ELECTIONS_for_polling_officer)  //polling officer  kk ongoing ellection kanan 
  router.route("/get_upcoming_ellection_for_polling_officer").get(Auth, isOfficer, rh.GET_UPCOMING_ELECTIONS_for_polling_officer)  //polling officer  kk oupcoming ellection kanan 


router.route("/update_election_shedule_for_admin/:id").put(Auth, isAdmin,rh.UPDATE_ELECTION_SCHEDULE)  //Adminkk election shedule update cheyyan
router.route("/delete_election_by_admin/:id").delete(Auth, isAdmin,rh.DELETE_ELECTION)  //Adminkk election delete cheyyan

router.route("/get_returning_officer_assigned_election").get(Auth, isReturningOfficer,rh.RO_GET_ACTIVE_ASSIGNMENT)  //returning officer kk thanne assign cheytha ellection eethanoo aa election shedule kanan
router.route("/get_single_returning_officer_details/:id").get(Auth, isAdmin,rh.ADMIN_GET_SINGLE_RETURNING_OFFICER_DETAILS)  //admin only

router.route("/update_my_own_returning_officer_details").put(Auth, isReturningOfficer, rh.UPDATE_OWN_RETURNING_OFFICER_DETAILS)  //oru returning officer  kk details update or edit cheyyan
router.route("/returning_officer_send_request_for_admin_details_edit").post(Auth, isReturningOfficer, rh.RETURNING_OFFICER_SEND_EDIT_REQUEST)  //returning officerkk details edit cheyyan adminkk request aykkan
router.route("/selected_returning_officer_details_edit_reject_approve/:id/decision").patch(Auth, isAdmin, rh. ADMIN_DECIDE_EDIT_REQUEST_BY_RETURNING_OFFICER)  //adminkk selected returning officernde details approve cheyyanum edit cheyyanum
router.route("/get_selected_returning_officer_request/:id").get(Auth, isAdmin, rh.ADMIN_VIEW_SINGLE_EDIT_REQUEST_BY_RETURNING_OFFICER)  //adminkk selected polling officer nde details aayittulla request kanan
router.route("/get_admin_approve_or_reject_my_request_returning_officer").get(Auth, isReturningOfficer,  rh.GET_RETURNING_OFFICER_ADMIN_UPDATE_STATUS)  //polling officer kk admin thande details edit cheythoo enn ariyan

//adminkk oru election puse and resume cheyyanulla route
router.route("/admin_pause_election/:electionId/pause").patch(Auth, isAdmin,  rh.ADMIN_PAUSE_ELECTION)  
router.route("/admin_resume_election/:electionId/resume").patch(Auth,isAdmin,  rh.ADMIN_RESUME_ELECTION)  
//adminkk oru election puse aanoo resume aanoo enn ariyanulla router
router.route("/admin_get_election_status_puse_or_resume/:electionId/pause-status").get(Auth,isAdmin,  rh.ADMIN_GET_ELECTION_PAUSE_STATUS)  


//password marannal // forgoat password
router.route("/user_forgoat_password_send_otp").post(  rh.FORGOT_PASSWORD_SEND_OTP)  //password marannal aathym ee api call cheyth email send cheyyuka
router.route("/user_forgoat_password_verify_otp").post(  rh.FORGOT_PASSWORD_VERIFY_OTP)  //email kodthal aa emaillekk otp varum appol aa otp and email kodkkanulla route
router.route("/user_reset_password").post(  rh.RESET_PASSWORD)  //user kk pasword reset cheyyan new pass confirm pass and email kodkkanam

//candidate adding
router.route("/ro_add_candidate").post(Auth, isReturningOfficer,  rh.RO_ADD_CANDIDATE)  //Ro kk thanne assign cheytha election leekk candidate ne add cheyyanulla route
router.route("/get_candidates_by_ro").get(Auth, isReturningOfficer,  rh. RO_GET_MY_CANDIDATES)  //Ro kk thaan add cheytha ella candidate neeyum kanan
router.route("/ro_edit_candidate_details/:candidateId").put(Auth, isReturningOfficer,  rh.RO_EDIT_CANDIDATE)  //Ro kk thaan add cheytha candidate nde details edit cheyyan
router.route("/ro_delete_candidate/:candidateId").delete(Auth, isReturningOfficer,  rh.RO_DELETE_CANDIDATE)  //Ro kk oru candidate ne delete cheyyan
router.route("/get_ongoing_election_candidates_for_voter").get(Auth, isVoter,  rh. GET_ONGOING_ELECTION_CANDIDATES_FOR_VOTER)  //voter kk thande constituency and states l malsarikkunna ongoing election le candidates ne kananulla route
router.route("/get_candidates_for_admin").get(Auth, isAdmin,  rh.ADMIN_GET_ALL_CANDIDATES)  //adminkk malsarikkunna ella candidates neyum kananum filter cheyyanum ulla route


//vote cheyth kazhinjal certificate down load cheyyanulla routes
router.route("/voter_certificates").get(Auth, isVoter,  rh. VOTER_GET_MY_CERTIFICATES)  //voter kk ongoing aaya election l thande vote rekhappeduthanulla routes
router.route("/voter_certificates/:id").get(Auth, isVoter,  rh.VOTER_GET_CERTIFICATE_BY_ID)  //voter kk ongoing aaya election l thande vote rekhappeduthanulla routes


// polling office l oru regiserd officer vannal ayal vote cheythu enn kanikkan(doble vote thadayan)
router.route("/polling_officer_marked_vote").post(Auth, isOfficer,  rh. OFFICER_MARK_VOTER_AS_VOTED)  //polling officerkk polling station l vanna voter vote cheythittundenn areekkan 



//website vazhi vote cheytha oru voter veendum polling station l vann vote cheyyan nokkiyal polling officer kk ath report cheyyan

router.route("/polling_officer_report_voter").post(Auth,isOfficer, rh.OFFICER_REPORT_VOTER);
router.route("/admin_get_all_reports").get(Auth, isAdmin, rh.ADMIN_GET_ALL_REPORTS);
router.route("/admin_reports_count").get(Auth, isAdmin, rh.ADMIN_GET_OPEN_REPORTS_COUNT);


//oru returning officerkk than add cheytha candidate n ethra vote labhichu enn ariyan

router.route("/ro_get_election_result/:electionId/results").get(Auth, isReturningOfficer, rh.RO_GET_ASSIGNED_ELECTION_RESULTS);

//adminkk upcoming/ongoing/completed elections kananulla route
router.route("/get_upcoming_elections_for_admin").get(Auth, isAdmin, rh.ADMIN_GET_UPCOMING_ELECTIONS);
router.route("/get_ongoing_elections_for_admin").get(Auth, isAdmin, rh.ADMIN_GET_ONGOING_ELECTIONS);
router.route("/get_completed_elections_for_admin").get(Auth, isAdmin, rh.ADMIN_GET_COMPLETED_ELECTIONS);

//admink oru election le candidate ne mathram kanan
router.route("/admin_get_candidates_by_one_election/:electionId/candidates").get(Auth, isAdmin, rh.ADMIN_GET_CANDIDATES_BY_ELECTION);

//adminkk oru single election le returning officers ne mathram kananulla router
router.route("/admin_get_returning_officers_by_single_election/:electionId/returning_officers").get(Auth, isAdmin, rh.ADMIN_GET_ASSIGNED_RO_BY_ELECTION);


//adminkk oru single ellection l malsarikkunna oroo candidates num ethra vote labhichu ennariyanulla router
router.route("/admin_get_votecount_for_a_single_election_candidates/:electionId/vote-counts").get(Auth, isAdmin, rh.ADMIN_GET_ELECTION_VOTE_COUNTS);


//oru voter kk vote cheyyunnathin munb face math aakunnundo enn verify cheyyan
router.route("/pic_and_verify_voter_face").post(Auth, isVoter, rh.VOTE_AUTH_START);
router.route("/verify_vote_auth_otp").post(Auth, isVoter, rh.VOTE_AUTH_VERIFY_OTP);


//vote cheyyan voter kkulla routes
router.route("/get_candidates_for_voter").get(Auth, isVoter,  rh.VOTER_GET_ONGOING_ELECTION_CANDIDATES)  //voter kk oru election ongoing aayaal vote cheyyan vendi candidates ne kanikkanulla routes
router.route("/voter_cast_vote").post(Auth, isVoter,  rh.VOTER_CAST_VOTE)  //voter kk ongoing aaya election l thande vote rekhappeduthanulla routes

//adminkk blocked users ne kananulla router
router.route("/admin_get_blocked_users").get(Auth, isAdmin,  rh.ADMIN_GET_BLOCKED_USERS)  

//adminkk single blocked user ne kananulla router

router.route("/admin_get_single_blocked_user/:id").get(Auth, isAdmin, rh.ADMIN_GET_SINGLE_BLOCKED_USER);

//oru userkk aa userumayi bandhappetta notification chellanum ath kananum vayikkanum ulla router
router.route("/user_get_notifications").get(Auth, rh.GET_MY_NOTIFICATIONS)  
router.route("/user_open_notifications/:id/open").get(Auth, rh.OPEN_NOTIFICATION)  
router.route("/read_all_notifications").patch(Auth, rh. MARK_ALL_NOTIFICATIONS_READ)  


//userkk name swayam update cheyyan
router.route("/user_update_name").put(Auth, rh.USER_UPDATE_MY_NAME)  

//voter kk oru electionle candidate ne mathram kanan
router.route("/voter_get_candidate_in_one_election/:electionId/candidates").get(Auth, isVoter,rh.VOTER_GET_ELECTION_CANDIDATES_BY_ELECTION_ID)  

//admin allengil polling officerkk oru votere name ,epic, aadhaar upayogich search cheyyanum state upayogich filter bcheyyanum ulla router
router.route("/search_voter").get(Auth,isAdminOrOfficer,rh. SEARCHVOTERS)  


//adminkk oru polling officerne name ,personal code naumber search cheyyanum state upayogich filter bcheyyanum ulla router
router.route("/search_polling_officer").get(Auth,isAdmin,rh. SEARCHOFFICERS)  


//adminkk oru returning officerne name ,id card naumber upayogich search cheyyanum state invited location upayogich filter cheyyanum ulla router
router.route("/search_returning_officer").get(Auth, isAdmin, rh.SEARCH_RETURNING_OFFICERS);

//ro kk oru single candidate nde details mathram ariyanulla router
router.route("/ro_get_single_candidate/:candidateId").get(Auth, isReturningOfficer, rh.RO_GET_MY_SINGLE_CANDIDATE);

//adminkk kk oru single candidate nde details mathram ariyanulla router
router.route("/admin_get_single_candidate/:candidateId").get(Auth, isAdmin, rh.ADMIN_GET_SINGLE_CANDIDATE);

//oru adminkk candidate ne name candidcate id upayogich search cheyyanum oru ellection l mathram malsarikkunna candidate allengil oru state l mathram malsarikkunaa candidate alllengil oru party upayogich filter cheyyanulla router

router.route("/admin_search_candidates").get(Auth, isAdmin, rh.ADMIN_SEARCH_CANDIDATES);

//oru returning officer kk candidate ne name and candidate id card number upayogich search cheyyanum party upayogich filter cheyyanumulla api
router.route("/ro_search_candidates").get(Auth, isReturningOfficer, rh.RO_SEARCH_MY_CANDIDATES);

//adminkk oru ellection ongoing aayaal aa ellection overview karyangal ariyan

router.route("/admin_overview_election/:electionId").get(Auth, isAdmin, rh.ADMIN_GET_ELECTION_STATUS);


//oru ellection ellection l ooroo time peried lum vete cheythavarude ennam graph mugna ariyanulla api
router.route("/admin_overview_election_time_wise/:electionId/online_votes_timeline").get(Auth, isAdmin, rh.ADMIN_GET_ONLINE_VOTES_TIMELINE);

//oru ongoing ellection l aa ellection nadakkunna state anusarich aa ellection l ethraper vote cheythu ethra per pending undenn adminkk ariyanulla router
router.route("/admin_overview_voterstatus/:electionId/voter_stats").get(Auth, isAdmin, rh.ADMIN_GET_ELECTION_VOTE_STATUS);


router.route("/get_completed_elections_for_ro").get(Auth, isReturningOfficer, rh.GET_COMPLETED_ELECTIONS_FOR_RO);






export default router
