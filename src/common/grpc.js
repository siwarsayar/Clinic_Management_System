const grpc = require("@grpc/grpc-js");
const protoLoader = require("@grpc/proto-loader");
const path = require("path");

function loadProto(fileName) {
  const protoPath = path.join(__dirname, "..", "..", "protos", fileName);
  const packageDefinition = protoLoader.loadSync(protoPath, {
    keepCase: true,
    longs: String,
    enums: String,
    defaults: true,
    oneofs: true
  });
  return grpc.loadPackageDefinition(packageDefinition).clinic;
}

function grpcError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function promisifyClient(client, method, payload) {
  return new Promise((resolve, reject) => {
    client[method](payload, (error, response) => {
      if (error) reject(error);
      else resolve(response);
    });
  });
}

module.exports = { grpc, loadProto, grpcError, promisifyClient };
