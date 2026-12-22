import { z } from 'zod';

const PercentageSchema = z.number().finite().min(0).max(100);

export const ResultingGradeInputSchema = z
  .object({
    currentGrade: PercentageSchema,
    currentWeight: PercentageSchema,
    assignmentWeight: PercentageSchema,
    assignmentScore: PercentageSchema,
  })
  .strict()
  .refine((value) => value.currentWeight + value.assignmentWeight > 0, {
    message: 'At least one weight must be greater than zero.',
  });
export type ResultingGradeInput = z.infer<typeof ResultingGradeInputSchema>;

export type ResultingGradeResult = {
  resultingGrade: number;
  change: number;
  combinedWeight: number;
  assumption: string;
};

export function calculateResultingGrade(input: ResultingGradeInput): ResultingGradeResult {
  const value = ResultingGradeInputSchema.parse(input);
  const combinedWeight = value.currentWeight + value.assignmentWeight;
  const resultingGrade =
    (value.currentGrade * value.currentWeight + value.assignmentScore * value.assignmentWeight) /
    combinedWeight;
  return {
    resultingGrade,
    change: resultingGrade - value.currentGrade,
    combinedWeight,
    assumption: 'Weights are percentages and are normalized across the entered items.',
  };
}

export const NeededScoreInputSchema = z
  .object({
    currentGrade: PercentageSchema,
    completedWeight: PercentageSchema,
    futureWeight: PercentageSchema.refine((value) => value > 0, {
      message: 'Future assignment weight must be greater than zero.',
    }),
    targetGrade: PercentageSchema,
  })
  .strict();
export type NeededScoreInput = z.infer<typeof NeededScoreInputSchema>;

export type NeededScoreStatus = 'achievable' | 'impossible' | 'already-guaranteed';
export type NeededScoreResult = {
  neededScore: number;
  status: NeededScoreStatus;
  combinedWeight: number;
  assumption: string;
};

export function calculateNeededScore(input: NeededScoreInput): NeededScoreResult {
  const value = NeededScoreInputSchema.parse(input);
  const combinedWeight = value.completedWeight + value.futureWeight;
  const neededScore =
    (value.targetGrade * combinedWeight - value.currentGrade * value.completedWeight) /
    value.futureWeight;
  const status: NeededScoreStatus =
    neededScore <= 0 ? 'already-guaranteed' : neededScore > 100 ? 'impossible' : 'achievable';
  return {
    neededScore,
    status,
    combinedWeight,
    assumption: 'Weights are percentages and are normalized across completed and future work.',
  };
}
