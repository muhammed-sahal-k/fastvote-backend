// // import express from "express"
// // import dotenv from "dotenv"
// // import connection from "./connection.js"
// // import Router from "./router.js"
// import cors from 'cors'

// import dotenv from "dotenv";
// dotenv.config();
// // import dotenv from "dotenv"
// // // import "dotenv/config";
// import express from "express"
// import connection from "./Connection.js"
// import Router from "./Router.js";
// import path from "path";

// // await Election.syncIndexes();
// // console.log("✅ Election indexes synced");




// dotenv.config()

// const app = express()
// app.use(express.json({limit:"50mb"}))
// app.use(cors())
// app.use("/api",Router)

// connection().then(()=>{
//     app.listen(process.env.PORT,()=>{
//         console.log(`server created at http://localhost:${process.env.PORT}`);
        
//     })
// }).catch((error)=>{
//     console.log(error);
    
// })



// const appp = express();

// // serve uploads
// appp.use("/uploads", express.static(path.join(process.cwd(), "uploads")));















// import cors from "cors";
// import dotenv from "dotenv";
// import express from "express";
// import path from "path";

// import connection from "./Connection.js";
// import Router from "./Router.js";

// dotenv.config();

// const app = express();

// // ✅ middlewares
// app.use(cors());
// app.use(express.json({ limit: "50mb" }));

// // ✅ serve uploaded files (proofs etc.)
// app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

// // ✅ api routes
// app.use("/api", Router);

// // ✅ start server after DB connect
// connection()
//   .then(() => {
//     app.listen(process.env.PORT, () => {
//       console.log(`✅ Server running at http://localhost:${process.env.PORT}`);
//     });
//   })
//   .catch((error) => {
//     console.log("❌ DB Connection Error:", error);
//   });























































///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////


import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import path from "path";
import connection from "./Connection.js";
import Router from "./Router.js";
dotenv.config();

const app = express();

app.use(cors());
app.use(express.json({ limit: "50mb" }));

// ✅ serve uploads (proof files)
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

app.use("/api", Router);

connection()
  .then(() => {
    app.listen(process.env.PORT, () => {
      console.log(`✅ Server running at http://localhost:${process.env.PORT}`);
    });
  })
  .catch((err) => console.log(err));



  /////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////










