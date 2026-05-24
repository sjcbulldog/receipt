import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

export type JobStatus = 'running' | 'complete' | 'error';

@Entity('parse_jobs')
export class ParseJob {
  /** 16-character hex string */
  @PrimaryColumn({ length: 16 })
  id: string;

  /** Raw API key value that submitted the job (for ownership queries) */
  @Column({ length: 255 })
  apiKeyValue: string;

  @Column({ length: 36 })
  fileId: string;

  @Column({ type: 'varchar', length: 16, default: 'running' })
  status: JobStatus;

  /** JSON-serialised ReceiptJson — populated when status = 'complete' */
  @Column({ type: 'longtext', nullable: true })
  resultJson: string | null;

  /** JSON-serialised string[] — populated when status = 'error' */
  @Column({ type: 'text', nullable: true })
  errorsJson: string | null;

  /** Raw OCR text from stage 1 — populated when OCR completes (even if extraction later fails) */
  @Column({ type: 'longtext', nullable: true })
  ocrText: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
