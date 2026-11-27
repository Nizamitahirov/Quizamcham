/** Server tərəfdə qiymətləndirmə üçün lazım olan tiplər (src/types.ts-in alt dəsti — eyni sahə adları). */
export type QuestionType = 'single' | 'multi' | 'truefalse' | 'type' | 'poll' | 'order' | 'slider' | 'wordcloud' | 'open' | 'slide' | 'match' | 'fill' | 'hotspot'
export type PointsMode = 'standard' | 'double' | 'none'
export interface Option { id: string; text: string; pair?: string }
export interface Hotspot { x: number; y: number; r: number }
export interface SliderCfg { min: number; max: number; step: number; answer: number; tolerance: number }
export interface Question {
  id: string; type: QuestionType; text: string; timeLimit: number; points: PointsMode; options: Option[]; correct: string[]
  accepted?: string[]; softMatch?: boolean; slider?: SliderCfg; hotspot?: Hotspot; matchSalt?: string
}
export type AnswerValue = string | string[] | number
export interface QuizSettings { scoring: 'speed' | 'accuracy' }
