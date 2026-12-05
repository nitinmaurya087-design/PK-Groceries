import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Patch,
  ConflictException,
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
  @Patch(':id') async update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = addressSchema.partial().safeParse(body);
    if (!parsed.success || !Object.keys(parsed.data ?? {}).length)
      throw new BadRequestException(
        parsed.success ? 'Provide address fields to update.' : parsed.error.flatten(),
      );
    const existing = await this.prisma.address.findFirst({ where: { id, userId: user.sub } });
    if (!existing) throw new BadRequestException('Address not found.');
    const { isDefault, ...fields } = parsed.data;
    const cleanFields = Object.fromEntries(
      Object.entries(fields).filter(([, value]) => value !== undefined),
    );
    return this.prisma.$transaction(async (tx) => {
      if (isDefault)
        await tx.address.updateMany({
          where: { userId: user.sub, isDefault: true },
          data: { isDefault: false },
        });
      return tx.address.update({
        where: { id },
        data: { ...cleanFields, ...(isDefault === undefined ? {} : { isDefault }) },
      });
    });
  }

  @Post(':id/default') async setDefault(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const exists = await this.prisma.address.findFirst({
      where: { id, userId: user.sub },
      select: { id: true },
    });
    if (!exists) throw new BadRequestException('Address not found.');
    return this.prisma.$transaction(async (tx) => {
      await tx.address.updateMany({ where: { userId: user.sub }, data: { isDefault: false } });
      return tx.address.update({ where: { id }, data: { isDefault: true } });
    });
  }
  @Delete(':id') async remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const existing = await this.prisma.address.findFirst({ where: { id, userId: user.sub } });
    if (!existing) return { removed: false };
    if (
      await this.prisma.order.count({
        where: { addressId: id, status: { notIn: ['CANCELLED', 'DELIVERED'] } },
      })
    )
      throw new ConflictException(
        'This address is attached to an active order and cannot be removed yet.',
      );
    return this.prisma.$transaction(async (tx) => {
      await tx.address.delete({ where: { id } });
      if (existing.isDefault) {
        const replacement = await tx.address.findFirst({
          where: { userId: user.sub },
          orderBy: { createdAt: 'desc' },
        });
        if (replacement)
          await tx.address.update({ where: { id: replacement.id }, data: { isDefault: true } });
      }
      return { removed: true };
    });
  }
}
