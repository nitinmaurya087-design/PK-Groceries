import { PrismaClient, ProductUnit, UserRole } from '@prisma/client';
import { hash } from 'bcryptjs';

const prisma = new PrismaClient();
const categoryNames = [
  'Atta & Flours',
  'Rice & Grains',
  'Dal & Pulses',
  'Cooking Oils',
  'Spices',
  'Snacks',
  'Beverages',
  'Biscuits',
  'Noodles & Pasta',
  'Dairy',
  'Personal Care',
  'Household Essentials',
];
const demoProducts: Array<{
  name: string;
  category: string;
  paise: number;
  unit: ProductUnit;
  unitLabel: string;
}> = [
  ['Demo Whole Wheat Atta 5 kg', 'Atta & Flours', 24500, 'KG', '5 kg'],
  ['Demo Multigrain Atta 5 kg', 'Atta & Flours', 31500, 'KG', '5 kg'],
  ['Demo Besan 1 kg', 'Atta & Flours', 9800, 'KG', '1 kg'],
  ['Demo Maida 1 kg', 'Atta & Flours', 4200, 'KG', '1 kg'],
  ['Demo Sooji 1 kg', 'Atta & Flours', 4800, 'KG', '1 kg'],
  ['Demo Basmati Rice 1 kg', 'Rice & Grains', 12500, 'KG', '1 kg'],
  ['Demo Sona Masoori Rice 5 kg', 'Rice & Grains', 31000, 'KG', '5 kg'],
  ['Demo Brown Rice 1 kg', 'Rice & Grains', 9500, 'KG', '1 kg'],
  ['Demo Poha 500 g', 'Rice & Grains', 4200, 'G', '500 g'],
  ['Demo Daliya 500 g', 'Rice & Grains', 3900, 'G', '500 g'],
  ['Demo Toor Dal 1 kg', 'Dal & Pulses', 14500, 'KG', '1 kg'],
  ['Demo Moong Dal 1 kg', 'Dal & Pulses', 12800, 'KG', '1 kg'],
  ['Demo Masoor Dal 1 kg', 'Dal & Pulses', 9900, 'KG', '1 kg'],
  ['Demo Chana Dal 1 kg', 'Dal & Pulses', 9200, 'KG', '1 kg'],
  ['Demo Rajma 500 g', 'Dal & Pulses', 8500, 'G', '500 g'],
  ['Demo Sunflower Oil 1 L', 'Cooking Oils', 14800, 'L', '1 L'],
  ['Demo Mustard Oil 1 L', 'Cooking Oils', 16200, 'L', '1 L'],
  ['Demo Groundnut Oil 1 L', 'Cooking Oils', 18900, 'L', '1 L'],
  ['Demo Ghee 500 ml', 'Cooking Oils', 31000, 'ML', '500 ml'],
  ['Demo Turmeric Powder 200 g', 'Spices', 4800, 'G', '200 g'],
  ['Demo Red Chilli Powder 200 g', 'Spices', 6200, 'G', '200 g'],
  ['Demo Coriander Powder 200 g', 'Spices', 5200, 'G', '200 g'],
  ['Demo Garam Masala 100 g', 'Spices', 7500, 'G', '100 g'],
  ['Demo Cumin Seeds 100 g', 'Spices', 6800, 'G', '100 g'],
  ['Demo Potato Chips 100 g', 'Snacks', 3000, 'G', '100 g'],
  ['Demo Namkeen Mix 200 g', 'Snacks', 5500, 'G', '200 g'],
  ['Demo Roasted Peanuts 200 g', 'Snacks', 4800, 'G', '200 g'],
  ['Demo Papad 200 g', 'Snacks', 6500, 'G', '200 g'],
  ['Demo Tea 250 g', 'Beverages', 13500, 'G', '250 g'],
  ['Demo Instant Coffee 100 g', 'Beverages', 18500, 'G', '100 g'],
  ['Demo Mango Drink 1 L', 'Beverages', 9900, 'L', '1 L'],
  ['Demo Lemon Drink 750 ml', 'Beverages', 4500, 'ML', '750 ml'],
  ['Demo Marie Biscuits 250 g', 'Biscuits', 3500, 'G', '250 g'],
  ['Demo Glucose Biscuits 250 g', 'Biscuits', 3000, 'G', '250 g'],
  ['Demo Cream Biscuits 150 g', 'Biscuits', 4000, 'G', '150 g'],
  ['Demo Digestive Biscuits 200 g', 'Biscuits', 6500, 'G', '200 g'],
  ['Demo Instant Noodles 280 g', 'Noodles & Pasta', 5600, 'G', '280 g'],
  ['Demo Masala Noodles 280 g', 'Noodles & Pasta', 5800, 'G', '280 g'],
  ['Demo Penne Pasta 500 g', 'Noodles & Pasta', 9200, 'G', '500 g'],
  ['Demo Vermicelli 400 g', 'Noodles & Pasta', 4800, 'G', '400 g'],
  ['Demo Toned Milk 1 L', 'Dairy', 6400, 'L', '1 L'],
  ['Demo Curd 400 g', 'Dairy', 4500, 'G', '400 g'],
  ['Demo Paneer 200 g', 'Dairy', 8500, 'G', '200 g'],
  ['Demo Butter 100 g', 'Dairy', 5800, 'G', '100 g'],
  ['Demo Bath Soap 4 pack', 'Personal Care', 12500, 'PACK', '4 pack'],
  ['Demo Shampoo 180 ml', 'Personal Care', 16500, 'ML', '180 ml'],
  ['Demo Toothpaste 150 g', 'Personal Care', 9800, 'G', '150 g'],
  ['Demo Handwash 250 ml', 'Personal Care', 8900, 'ML', '250 ml'],
  ['Demo Dishwash Liquid 500 ml', 'Household Essentials', 9200, 'ML', '500 ml'],
  ['Demo Laundry Detergent 1 kg', 'Household Essentials', 14500, 'KG', '1 kg'],
  ['Demo Floor Cleaner 1 L', 'Household Essentials', 11000, 'L', '1 L'],
  ['Demo Toilet Cleaner 500 ml', 'Household Essentials', 8800, 'ML', '500 ml'],
].map(([name, category, paise, unit, unitLabel]) => ({
  name: String(name),
  category: String(category),
  paise: Number(paise),
  unit: unit as ProductUnit,
  unitLabel: String(unitLabel),
}));

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPhone = process.env.ADMIN_PHONE?.trim();
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (adminEmail || adminPhone || adminPassword) {
    if (!adminEmail || !adminPhone || !adminPassword || adminPassword.length < 12)
      throw new Error(
        'Set ADMIN_EMAIL, ADMIN_PHONE, and ADMIN_PASSWORD (at least 12 characters) together to bootstrap an admin account.',
      );
    await prisma.user.upsert({
      where: { email: adminEmail },
      update: {
        phone: adminPhone,
        name: 'PK Groceries Admin',
        role: UserRole.ADMIN,
        isActive: true,
      },
      create: {
        name: 'PK Groceries Admin',
        email: adminEmail,
        phone: adminPhone,
        role: UserRole.ADMIN,
        passwordHash: await hash(adminPassword, 12),
      },
    });
    console.log(`Bootstrapped admin account ${adminEmail}.`);
  }
  for (const [sortOrder, name] of categoryNames.entries()) {
    await prisma.category.upsert({
      where: { slug: slug(name) },
      update: { name, isDemo: true },
      create: {
        name,
        slug: slug(name),
        isDemo: true,
        description: 'Demo category — replace with verified store catalogue.',
        sortOrder,
      },
    });
  }
  for (const [index, product] of demoProducts.entries()) {
    const category = await prisma.category.findUniqueOrThrow({
      where: { slug: slug(product.category) },
    });
    const productSlug = slug(product.name);
    await prisma.product.upsert({
      where: { slug: productSlug },
      update: {
        categoryId: category.id,
        name: product.name,
        pricePaise: product.paise,
        unit: product.unit,
        unitLabel: product.unitLabel,
        isDemo: true,
      },
      create: {
        categoryId: category.id,
        name: product.name,
        slug: productSlug,
        sku: `DEMO-${String(index + 1).padStart(3, '0')}`,
        description: 'Sample listing for development only. Not actual store stock or pricing.',
        pricePaise: product.paise,
        unit: product.unit,
        unitLabel: product.unitLabel,
        stockQty: 0,
        isDemo: true,
        isActive: true,
      },
    });
  }
  console.log(
    `Seeded ${categoryNames.length} demo categories and ${demoProducts.length} demo products (all stock set to zero).`,
  );
}
function slug(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}
main().finally(() => prisma.$disconnect());
