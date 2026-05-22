import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('apikeys')
export class ApiKey {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true, length: 255 })
  key: string;

  @Column({ length: 100, default: '' })
  firstName: string;

  @Column({ length: 100, default: '' })
  lastName: string;

  @Column({ length: 30, default: '' })
  phone: string;

  @Column({ length: 255, default: '' })
  email: string;

  @CreateDateColumn()
  createdAt: Date;
}
