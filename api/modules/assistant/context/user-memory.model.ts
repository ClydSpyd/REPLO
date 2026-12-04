import mongoose from "mongoose";

// Type	        Examples	                                Behaviour
// Durable	    Exercise preferences, dietary requirements	Retain until contradicted
// Evolving	    Training goals, injuries, limitations	    Update as circumstances change
// Historical	Milestones, previous achievements	        Retain as historical facts

const memoryCategory = {
  DURABLE: "Durable",
  EVOLVING: "Evolving",
  HISTORICAL: "Historical",
} as const;

const userMemoryEntrySchema = new mongoose.Schema(
  {
    category: {
      type: String,
      enum: Object.values(memoryCategory),
      required: true,
    },
    content: { type: String, required: true },
    sourceConversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
    },
  },
  { timestamps: true },
);

const userMemoryDataSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    unique: true,
  },
  entries: [userMemoryEntrySchema],
});

const UserMemoryData = mongoose.model("UserMemoryData", userMemoryDataSchema);

export { memoryCategory, userMemoryEntrySchema, UserMemoryData };
