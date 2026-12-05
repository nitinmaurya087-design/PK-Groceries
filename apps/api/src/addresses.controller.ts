import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { addressSchema } from '@pk-groceries/shared';
import { AuthGuard } from './auth/auth.guard';
import { AuthUser, CurrentUser } from './auth/current-user';
import { PrismaService } from './prisma.service';

@Controller('v1/addresses')
@UseGuards(AuthGuard)
export class AddressesController {
  constructor(private readonly prisma: PrismaService) {}
  @Get() list(@CurrentUser() user: AuthUser) {
    return this.prisma.address.findMany({
      where: { userId: user.sub },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  }
  @Post() async create(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const parsed = addressSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const input = parsed.data;
    return this.prisma.$transaction(async (tx) => {
      if (input.isDefault)
        await tx.address.updateMany({
          where: { userId: user.sub, isDefault: true },
          data: { isDefault: false },
        });
      const { isDefault, line2, ...address } = input;
      return tx.address.create({
        data: {
          ...address,
          ...(line2 ? { line2 } : {}),
          userId: user.sub,
          isDefault: isDefault || (await tx.address.count({ where: { userId: user.sub } })) === 0,
        },
      });
    });
  }
  @Delete(':id') async remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const result = await this.prisma.address.deleteMany({ where: { id, userId: user.sub } });
    return { removed: result.count === 1 };
  }
}
