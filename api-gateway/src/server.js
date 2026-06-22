const path = require("path");
const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const { ApolloServer } = require("@apollo/server");
const { expressMiddleware } = require("@apollo/server/express4");
const restRoutes = require("./restRoutes");
const { typeDefs, resolvers } = require("./graphql");

async function main() {
  const app = express();
  const port = Number(process.env.PORT || 3000);

  app.use(cors());
  app.use(bodyParser.json());
  app.use(express.static(path.join(__dirname, "..", "public")));
  app.use("/api", restRoutes);

  const apollo = new ApolloServer({ typeDefs, resolvers });
  await apollo.start();
  app.use("/graphql", expressMiddleware(apollo));

  app.listen(port, () => {
    console.log(`api-gateway disponible sur http://localhost:${port}`);
    console.log(`REST: http://localhost:${port}/api`);
    console.log(`GraphQL: http://localhost:${port}/graphql`);
  });
}

main().catch((error) => {
  console.error("Erreur api-gateway", error);
  process.exit(1);
});
