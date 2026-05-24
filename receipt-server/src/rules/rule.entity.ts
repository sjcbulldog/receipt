import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type RuleOperation = 'ocr' | 'extraction';

@Entity('rules')
export class Rule {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 1024 })
  text: string;

  /** Which pipeline stage this rule applies to: 'ocr' (image→text) or 'extraction' (text→JSON). */
  @Column({ length: 16, default: 'extraction' })
  operation: RuleOperation;

  @CreateDateColumn()
  createdAt: Date;
}
