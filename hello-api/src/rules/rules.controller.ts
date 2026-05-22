import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { IsIn, IsString, MinLength } from 'class-validator';
import { ApiKeyGuard } from '../api-key.guard';
import { RulesService } from './rules.service';
import type { RuleOperation } from './rule.entity';
import { apiResponse } from '../common/api-response';

class AddRuleDto {
  @IsString()
  @IsIn(['ocr', 'extraction'])
  operation: RuleOperation;

  @IsString()
  @MinLength(1)
  text: string;
}

function parseOperation(op: string | undefined): RuleOperation | undefined {
  if (op === 'ocr' || op === 'extraction') return op;
  if (op !== undefined) throw new BadRequestException(`operation must be "ocr" or "extraction"`);
  return undefined;
}

@Controller('rules')
@UseGuards(ApiKeyGuard)
export class RulesController {
  constructor(private readonly rulesService: RulesService) {}

  /** GET /rules?operation=ocr|extraction — list rules (all if no operation given) */
  @Get()
  async listRules(@Query('operation') op?: string): Promise<object> {
    const operation = parseOperation(op);
    const rules = await this.rulesService.listRules(operation);
    return apiResponse('/rules', { operation: operation ?? 'all', rules });
  }

  /** POST /rules  { operation, text } — add a rule for a specific stage */
  @Post()
  async addRule(@Body() dto: AddRuleDto): Promise<object> {
    const rule = await this.rulesService.addRule(dto.text, dto.operation);
    return apiResponse('/rules', { rule });
  }

  /** DELETE /rules/:id — remove a specific rule by ID */
  @Delete(':id')
  async deleteRule(@Param('id', ParseIntPipe) id: number): Promise<object> {
    const rules = await this.rulesService.listRules();
    if (!rules.find(r => r.id === id)) {
      throw new NotFoundException(`Rule ${id} not found`);
    }
    await this.rulesService.deleteRule(id);
    return apiResponse('/rules', { deleted: id });
  }

  /** DELETE /rules?operation=ocr|extraction — clear all rules for a stage (or all if omitted) */
  @Delete()
  async clearRules(@Query('operation') op?: string): Promise<object> {
    const operation = parseOperation(op);
    const count = await this.rulesService.clearRules(operation);
    return apiResponse('/rules', { deleted: count });
  }
}
