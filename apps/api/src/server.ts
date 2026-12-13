import { PORT } from "./env.js";
import { app } from "./app.js";

function startServer() {
  app.listen(PORT, () => {
    console.log(`APP RUNNING ON: http://localhost:${PORT}`);
  })
}

startServer();