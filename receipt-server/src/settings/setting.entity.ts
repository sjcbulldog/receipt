import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('settings')
export class Setting {
  @PrimaryColumn({ length: 128 })
  key: string;

  @Column({ length: 512 })
  value: string;

  @UpdateDateColumn()
  updatedAt: Date;
}
