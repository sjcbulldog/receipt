import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Rule, RuleOperation } from './rule.entity';

@Injectable()
export class RulesService {
  constructor(
    @InjectRepository(Rule)
    private readonly ruleRepo: Repository<Rule>,
  ) {}

  async addRule(text: string, operation: RuleOperation): Promise<Rule> {
    return this.ruleRepo.save(this.ruleRepo.create({ text, operation }));
  }

  async listRules(operation?: RuleOperation): Promise<Rule[]> {
    const where = operation ? { operation } : {};
    return this.ruleRepo.find({ where, order: { createdAt: 'ASC' } });
  }

  async getRuleTexts(operation: RuleOperation): Promise<string[]> {
    const rules = await this.listRules(operation);
    return rules.map(r => r.text);
  }

  async deleteRule(id: number): Promise<void> {
    await this.ruleRepo.delete(id);
  }

  async clearRules(operation?: RuleOperation): Promise<number> {
    if (operation) {
      const rules = await this.listRules(operation);
      if (rules.length > 0) await this.ruleRepo.delete(rules.map(r => r.id));
      return rules.length;
    }
    const rules = await this.listRules();
    await this.ruleRepo.clear();
    return rules.length;
  }
}
