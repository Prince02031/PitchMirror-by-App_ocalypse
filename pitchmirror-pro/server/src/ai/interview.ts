import { z } from "zod";
import { generateStructured, type PlanStage } from "./openrouter.js";

const QuestionSchema = z.object({
  prompt: z.string().min(10).max(300),
  competency: z.string().min(2).max(60).optional(),
  detail: z.string().max(240).optional(),
});

const PlanSchema = z.object({
  questions: z.array(QuestionSchema).length(3),
});

export interface InterviewPlan {
  stages: PlanStage[];
  model: string;
  context: string;
  difficulty: string;
}

const SYSTEM_PROMPT = `You generate behavioural job-interview questions for a practice app.
Rules:
- Generate exactly 3 questions.
- Each question must target a different competency: ownership, failure, or conflict.
- Questions must be answerable with the STAR method and fit a 90-second spoken answer.
- Keep each question under 30 words. No multi-part questions.
- Return JSON only, matching: {"questions":[{"prompt":"...","competency":"Ownership","detail":"one short coaching hint"}]}
- No markdown, no code fences, no commentary.`;

export async function generateInterviewPlan(
  context: string,
  difficulty: string,
): Promise<InterviewPlan> {
  const { data, model } = await generateStructured(
    SYSTEM_PROMPT,
    `Difficulty: ${difficulty}\nCandidate context: ${context}`,
    PlanSchema,
    700,
  );

  const stages = data.questions.flatMap((question, index) => {
    const competency = question.competency ?? `Question ${index + 1}`;
    return [
      {
        id: `ai-${index}-prep`,
        kind: "prep" as const,
        title: `Think: ${competency}`,
        prompt: "Plan your situation, task, action and result in 15 seconds.",
        durationSec: 15,
        competency,
      },
      {
        id: `ai-${index}`,
        kind: "response" as const,
        title: competency,
        prompt: question.prompt,
        detail: question.detail ?? "Use STAR: situation, task, action, result.",
        durationSec: 90,
        competency,
      },
    ];
  });

  return { stages, model, context, difficulty };
}
