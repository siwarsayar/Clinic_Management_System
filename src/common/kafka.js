const { Kafka } = require("kafkajs");

function getKafka() {
  const brokers = (process.env.KAFKA_BROKERS || "localhost:9092")
    .split(",")
    .map((broker) => broker.trim())
    .filter(Boolean);

  return new Kafka({
    clientId: process.env.KAFKA_CLIENT_ID || "clinic-platform",
    brokers
  });
}

async function connectWithRetry(connect, label, retries = 20) {
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await connect();
      return;
    } catch (error) {
      if (attempt === retries) throw error;
      console.log(`${label} indisponible, nouvelle tentative ${attempt}/${retries}`);
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
}

async function createProducer() {
  const producer = getKafka().producer();
  await connectWithRetry(() => producer.connect(), "Kafka producer");
  return {
    sendJson(topic, event) {
      return producer.send({
        topic,
        messages: [
          {
            key: event.type || topic,
            value: JSON.stringify({
              ...event,
              occurred_at: new Date().toISOString()
            })
          }
        ]
      });
    }
  };
}

async function startConsumer(groupId, topics, handler) {
  const consumer = getKafka().consumer({ groupId });
  await connectWithRetry(() => consumer.connect(), `Kafka consumer ${groupId}`);
  for (const topic of topics) {
    await consumer.subscribe({ topic, fromBeginning: false });
  }
  await consumer.run({
    eachMessage: async ({ topic, message }) => {
      const payload = JSON.parse(message.value.toString());
      await handler(topic, payload);
    }
  });
}

module.exports = { createProducer, startConsumer };
