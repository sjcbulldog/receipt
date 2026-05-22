import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryColumn,
} from 'typeorm';
import { ApiKey } from '../keys/api-key.entity';

@Entity('files')
export class FileRecord {
  @PrimaryColumn({ length: 36 })
  id: string;

  @Column({ length: 255 })
  originalName: string;

  @Column({ length: 1024 })
  storagePath: string;

  @ManyToOne(() => ApiKey, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'apiKeyId' })
  apiKey: ApiKey;

  @Column({ nullable: true })
  apiKeyId: number;

  /** UUID of the rendered image FileRecord, set when this file is a PDF that has been rendered. */
  @Column({ nullable: true, length: 36, default: null })
  renderedImageId: string | null;

  @OneToOne(() => FileRecord, { nullable: true, onDelete: 'SET NULL', eager: false })
  @JoinColumn({ name: 'renderedImageId' })
  renderedImage: FileRecord | null;

  @CreateDateColumn()
  createdAt: Date;
}
