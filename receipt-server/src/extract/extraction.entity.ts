import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { FileRecord } from '../files/file-record.entity';

@Entity('extractions')
export class Extraction {
  @PrimaryColumn({ length: 36 })
  id: string;

  @ManyToOne(() => FileRecord, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'fileId' })
  file: FileRecord | null;

  @Column({ nullable: true, length: 36 })
  fileId: string | null;

  @Column({ length: 1024 })
  extractedPath: string;

  /** How the text was extracted: 'ollama-vision:<model>' | 'tesseract' */
  @Column({ length: 64, default: 'tesseract' })
  ocrMethod: string;

  @CreateDateColumn()
  createdAt: Date;
}
