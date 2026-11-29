import test from 'node:test';
import assert from 'node:assert/strict';
import {
  categorizeStoreItemsForAdmin,
  computeEquippedRewardsUpdate,
  evaluatePurchaseEligibility,
  filterStoreItemsForUser,
  getRewardVisualStyles,
  INITIAL_XP_STORE_ITEMS,
  INSUFFICIENT_XP_MESSAGE,
  isStoreItemVisibleToClass,
  mergeXpTransactionHistory,
  PREMIUM_STUDY_MATERIAL_TYPES,
  resolveAvatarVisualProfile,
  resolveStoreItemImageUrl,
  validateStoreImageFile,
  validateStoreItemInput,
  validateStudyMaterialFile,
  XP_STORE_CATEGORIES,
} from './xpStoreUtils';
import {
  buildStudyMaterialFileName,
  buildStudyMaterialPdfBytes,
  resolveStudyMaterialBlueprint,
} from './studyPdfGenerator';
import type {
  UserInventoryItem,
  XpEventRecord,
  XpStoreItem,
  XpTransactionRecord,
} from '../types';

function makeItem(overrides: Partial<XpStoreItem> = {}): XpStoreItem {
  return {
    id: 'test_item_frame',
    name: 'Premium Profile Frame',
    description: 'Glowing luxury profile ring.',
    imageUrl: 'https://storage.googleapis.com/naxora-store/frame.png',
    priceXp: 2000,
    category: 'Profile Customization',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    effectSlot: 'profileFrame',
    effectKey: 'aurora_ring',
    purchaseCount: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    createdAtMs: 1767225600000,
    updatedAt: '2026-01-01T00:00:00.000Z',
    updatedAtMs: 1767225600000,
    ...overrides,
  };
}

test('INITIAL_XP_STORE_ITEMS provides 39 valid published products covering all 6 categories, avatars, football cosmetics & 10 Premium Study Material types with real studio images (zero SVGs)', () => {
  assert.equal(INITIAL_XP_STORE_ITEMS.length, 39);
  const ids = new Set(INITIAL_XP_STORE_ITEMS.map((i) => i.id));
  assert.equal(ids.size, 39);

  for (const category of XP_STORE_CATEGORIES) {
    assert.ok(
      INITIAL_XP_STORE_ITEMS.some((i) => i.category === category),
      `Missing seeded product for category ${category}`
    );
  }

  // Verify all 10 required core Premium Study Material types are present
  const required10Types = PREMIUM_STUDY_MATERIAL_TYPES.slice(0, 10);
  for (const studyType of required10Types) {
    assert.ok(
      INITIAL_XP_STORE_ITEMS.some(
        (i) =>
          i.category === 'Premium Study Materials' && i.studyProductType === studyType
      ),
      `Missing seeded Premium Study Material for type: ${studyType}`
    );
  }

  // Verify class-isolated study packs exist for Class 8, Class 9, and Class 10
  for (const cls of ['8', '9', '10'] as const) {
    assert.ok(
      INITIAL_XP_STORE_ITEMS.some(
        (i) => i.category === 'Premium Study Materials' && i.classLevel === cls
      ),
      `Missing class-specific Premium Study Material for Class ${cls}`
    );
  }

  for (const item of INITIAL_XP_STORE_ITEMS) {
    // Zero SVG geometric placeholders allowed
    assert.equal(
      /^data:image\/svg\+xml/i.test(item.imageUrl),
      false,
      `Seeded item ${item.id} must NOT use SVG placeholder`
    );
    assert.match(
      item.imageUrl,
      /^\/store-images\/.+\.jpg$/,
      `Seeded item ${item.id} must use a real studio image in /store-images/`
    );

    const check = validateStoreItemInput({
      name: item.name,
      description: item.description,
      priceXp: item.priceXp,
      category: item.category,
      availability: item.availability,
      stockQuantity: item.stockQuantity,
      status: item.status,
      imageUrl: item.imageUrl,
      classLevel: item.classLevel,
      subjectId: item.subjectId,
      studyProductType: item.studyProductType,
    });
    assert.equal(check.valid, true, `Seeded item ${item.id} failed validation: ${check.error}`);
  }
});

test('resolveStoreItemImageUrl upgrades legacy geometric SVG or empty URLs while preserving valid admin-uploaded images', () => {
  const legacySvgItem = makeItem({
    id: 'legacy_svg_notes',
    category: 'Premium Study Materials',
    effectSlot: 'studyReward',
    effectKey: 'formula_sheets',
    studyProductType: 'Formula Sheets',
    imageUrl: 'data:image/svg+xml;charset=UTF-8,%3Csvg%3E%3C/svg%3E',
  });
  const upgraded = resolveStoreItemImageUrl(legacySvgItem);
  assert.match(upgraded, /^\/store-images\/store_formula_sheet_/);

  const adminUploadedItem = makeItem({
    id: 'custom_admin_item',
    imageUrl: 'https://firebasestorage.googleapis.com/v0/b/naxora/o/custom-cover.webp',
  });
  assert.equal(
    resolveStoreItemImageUrl(adminUploadedItem),
    'https://firebasestorage.googleapis.com/v0/b/naxora/o/custom-cover.webp'
  );
});

test('PART 5: Strict class isolation in XP Store (Class 8 sees Class 8 + Common only, never Class 9 or 10; Admin sees all)', () => {
  const class8Items = filterStoreItemsForUser(INITIAL_XP_STORE_ITEMS, {
    category: 'Premium Study Materials',
    userGrade: '8',
    isAdmin: false,
  });
  assert.ok(class8Items.some((i) => i.classLevel === '8'));
  assert.ok(class8Items.some((i) => i.classLevel === 'common'));
  assert.equal(
    class8Items.some((i) => i.classLevel === '9' || i.classLevel === '10'),
    false,
    'Class 8 student must NEVER see Class 9 or Class 10 study materials'
  );

  const class9Items = filterStoreItemsForUser(INITIAL_XP_STORE_ITEMS, {
    category: 'Premium Study Materials',
    userGrade: '9',
    isAdmin: false,
  });
  assert.ok(class9Items.some((i) => i.classLevel === '9'));
  assert.equal(
    class9Items.some((i) => i.classLevel === '8' || i.classLevel === '10'),
    false,
    'Class 9 student must NEVER see Class 8 or Class 10 study materials'
  );

  const class10Items = filterStoreItemsForUser(INITIAL_XP_STORE_ITEMS, {
    category: 'Premium Study Materials',
    userGrade: '10',
    isAdmin: false,
  });
  assert.ok(class10Items.some((i) => i.classLevel === '10'));
  assert.equal(
    class10Items.some((i) => i.classLevel === '8' || i.classLevel === '9'),
    false,
    'Class 10 student must NEVER see Class 8 or Class 9 study materials'
  );

  const adminAllStudy = filterStoreItemsForUser(INITIAL_XP_STORE_ITEMS, {
    category: 'Premium Study Materials',
    userGrade: '10',
    isAdmin: true,
  });
  assert.ok(adminAllStudy.some((i) => i.classLevel === '8'));
  assert.ok(adminAllStudy.some((i) => i.classLevel === '9'));
  assert.ok(adminAllStudy.some((i) => i.classLevel === '10'));

  // Cross-class purchase is strictly rejected
  const class10Pack = INITIAL_XP_STORE_ITEMS.find((i) => i.classLevel === '10')!;
  const crossClassBuy = evaluatePurchaseEligibility({
    userXp: 10000,
    item: class10Pack,
    ownedItemIds: [],
    userGrade: '8',
    isAdmin: false,
  });
  assert.equal(crossClassBuy.allowed, false);
  assert.equal(crossClassBuy.code, 'CLASS_RESTRICTED');
  assert.equal(isStoreItemVisibleToClass(class10Pack, { userGrade: '8', isAdmin: false }), false);
});

test('PART 5B: Subject filter and Chapter/Topic search accurately narrow Premium Study Materials', () => {
  const physicsClass9 = filterStoreItemsForUser(INITIAL_XP_STORE_ITEMS, {
    category: 'Premium Study Materials',
    subjectId: 'physics',
    userGrade: '9',
    isAdmin: false,
  });
  assert.ok(physicsClass9.length >= 2);
  assert.ok(physicsClass9.every((i) => i.subjectId === 'physics'));

  const searchPeriodic = filterStoreItemsForUser(INITIAL_XP_STORE_ITEMS, {
    category: 'Premium Study Materials',
    searchQuery: 'periodic',
    userGrade: '9',
    isAdmin: false,
  });
  assert.ok(searchPeriodic.some((i) => i.id === 'reward_class9_chem_mindmaps'));
});

test('TEST 1: XP Store purchase with 2,500 XP buying 2,000 XP item leaves 500 XP and blocks re-buy or insufficient XP', () => {
  const item = makeItem({ priceXp: 2000 });

  const buy1 = evaluatePurchaseEligibility({
    userXp: 2500,
    item,
    ownedItemIds: [],
  });
  assert.equal(buy1.allowed, true);
  assert.equal(buy1.remainingBalance, 500);

  const duplicateBuy = evaluatePurchaseEligibility({
    userXp: 5000,
    item,
    ownedItemIds: [item.id],
  });
  assert.equal(duplicateBuy.allowed, false);
  assert.equal(duplicateBuy.code, 'ALREADY_OWNED');

  const anotherItem = makeItem({
    id: 'reward_golden_crown',
    name: 'Golden Crown',
    priceXp: 2000,
  });
  const insufficientBuy = evaluatePurchaseEligibility({
    userXp: 500,
    item: anotherItem,
    ownedItemIds: [item.id],
  });
  assert.equal(insufficientBuy.allowed, false);
  assert.equal(insufficientBuy.code, 'INSUFFICIENT_XP');
  assert.equal(insufficientBuy.error, INSUFFICIENT_XP_MESSAGE);
  assert.equal(
    insufficientBuy.error,
    'Not Enough XP! Complete more activities to unlock this reward.'
  );
  assert.equal(insufficientBuy.remainingBalance, 500);
});

test('TEST 1B: Limited stock items block purchases at 0 stock and unpublished/deleted items are blocked', () => {
  const outOfStockItem = makeItem({
    availability: 'limited',
    stockQuantity: 0,
    priceXp: 500,
  });
  const resStock = evaluatePurchaseEligibility({
    userXp: 5000,
    item: outOfStockItem,
    ownedItemIds: [],
  });
  assert.equal(resStock.allowed, false);
  assert.equal(resStock.code, 'OUT_OF_STOCK');

  const draftItem = makeItem({ status: 'draft', priceXp: 500 });
  const resDraft = evaluatePurchaseEligibility({
    userXp: 5000,
    item: draftItem,
    ownedItemIds: [],
  });
  assert.equal(resDraft.allowed, false);
  assert.equal(resDraft.code, 'NOT_PUBLISHED');

  const deletedItem = makeItem({ isDeleted: true, priceXp: 500 });
  const resDeleted = evaluatePurchaseEligibility({
    userXp: 5000,
    item: deletedItem,
    ownedItemIds: [],
  });
  assert.equal(resDeleted.allowed, false);
  assert.equal(resDeleted.code, 'NOT_PUBLISHED');
});

test('TEST 2: Admin XP Store image & study document validation accepts valid files and rejects invalid types, >limit, and blob URLs', () => {
  assert.equal(
    validateStoreImageFile({ name: 'cover.png', type: 'image/png', size: 1024 * 400 }).valid,
    true
  );
  assert.equal(
    validateStoreImageFile({ name: 'cover.webp', type: 'image/webp', size: 1024 * 1200 }).valid,
    true
  );
  assert.equal(
    validateStoreImageFile({ name: 'bad.svg', type: 'image/svg+xml', size: 1200 }).valid,
    false
  );
  assert.equal(
    validateStoreImageFile({ name: 'huge.png', type: 'image/png', size: 6 * 1024 * 1024 }).valid,
    false
  );

  // Study material document validation
  assert.equal(
    validateStudyMaterialFile({
      name: 'physics_notes.pdf',
      type: 'application/pdf',
      size: 2 * 1024 * 1024,
    }).valid,
    true
  );
  assert.equal(
    validateStudyMaterialFile({
      name: 'mindmap.png',
      type: 'image/png',
      size: 512 * 1024,
    }).valid,
    true
  );
  assert.equal(
    validateStudyMaterialFile({
      name: 'revision_guide.docx',
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      size: 1024 * 800,
    }).valid,
    true
  );
  assert.equal(
    validateStudyMaterialFile({
      name: 'malware.exe',
      type: 'application/x-msdownload',
      size: 2048,
    }).valid,
    false
  );
  assert.equal(
    validateStudyMaterialFile({
      name: 'too_big.pdf',
      type: 'application/pdf',
      size: 26 * 1024 * 1024,
    }).valid,
    false
  );

  // Reject temporary blob: preview URL
  const blobCheck = validateStoreItemInput({
    name: 'Test Study Notes',
    description: 'Valid study notes description',
    priceXp: 500,
    category: 'Premium Study Materials',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    imageUrl: 'blob:https://example.com/1234-5678',
    classLevel: '9',
    subjectId: 'physics',
  });
  assert.equal(blobCheck.valid, false);
  assert.match(blobCheck.error || '', /temporary local preview/i);

  // Accept permanent storage URL
  const validCheck = validateStoreItemInput({
    name: 'Class 9 Optics Notes',
    description: 'Complete ICSE Class 9 Optics revision pack',
    priceXp: 500,
    category: 'Premium Study Materials',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    imageUrl: 'https://firebasestorage.googleapis.com/v0/b/app/o/cover.png',
    classLevel: '9',
    subjectId: 'physics',
  });
  assert.equal(validCheck.valid, true);
});

test('PART 4: Study PDF Generator builds valid standards-compliant PDF-1.4 bytes for all 10 study product types', () => {
  const studyItems = INITIAL_XP_STORE_ITEMS.filter(
    (i) => i.category === 'Premium Study Materials'
  );
  assert.ok(studyItems.length >= 10);

  for (const item of studyItems) {
    const invItem: UserInventoryItem = {
      itemId: item.id,
      userId: 'u_test',
      purchaseId: 'p_test',
      itemName: item.name,
      itemDescription: item.description,
      itemImage: item.imageUrl,
      category: item.category,
      effectSlot: 'studyReward',
      effectKey: item.effectKey,
      xpSpent: item.priceXp,
      purchasedAt: '2026-03-01T00:00:00.000Z',
      purchasedAtMs: 1772323200000,
      isActive: false,
      studyProductType: item.studyProductType,
      classLevel: item.classLevel,
      subjectId: item.subjectId,
      chapterTopic: item.chapterTopic,
      hasStudyFile: true,
    };

    const blueprint = resolveStudyMaterialBlueprint(invItem);
    assert.ok(blueprint.sections.length >= 2);

    const bytes = buildStudyMaterialPdfBytes({ item: invItem, studentName: 'Aarav Sharma' });
    assert.ok(bytes.length > 500, `PDF too small for ${item.id}`);
    const text = new TextDecoder('latin1').decode(bytes);
    assert.ok(text.startsWith('%PDF-1.4\n'), `Invalid PDF header for ${item.id}`);
    assert.ok(text.trimEnd().endsWith('%%EOF'), `Missing %%EOF trailer for ${item.id}`);
    assert.match(buildStudyMaterialFileName(item.name), /\.pdf$/);
  }
});

test('TEST 2B: Draft, disabled, and deleted items never appear in normal user XP Store; admin buckets them including studyMaterials', () => {
  const pub = makeItem({
    id: 'pub1',
    status: 'published',
    priceXp: 400,
    category: 'Premium Study Materials',
    classLevel: 'common',
  });
  const draft = makeItem({ id: 'draft1', status: 'draft', priceXp: 300 });
  const disabled = makeItem({ id: 'dis1', status: 'disabled', priceXp: 500 });
  const oos = makeItem({
    id: 'oos1',
    status: 'published',
    availability: 'limited',
    stockQuantity: 0,
    priceXp: 900,
  });
  const deleted = makeItem({ id: 'del1', status: 'published', isDeleted: true, priceXp: 200 });

  const userItems = filterStoreItemsForUser([pub, draft, disabled, oos, deleted]);
  assert.deepEqual(
    userItems.map((i) => i.id),
    ['pub1', 'oos1']
  );

  const buckets = categorizeStoreItemsForAdmin([pub, draft, disabled, oos, deleted]);
  assert.deepEqual(buckets.published.map((i) => i.id), ['pub1']);
  assert.deepEqual(buckets.studyMaterials.map((i) => i.id), ['pub1']);
  assert.deepEqual(buckets.drafts.map((i) => i.id), ['draft1']);
  assert.deepEqual(buckets.outOfStock.map((i) => i.id), ['oos1']);
  assert.deepEqual(buckets.disabled.map((i) => i.id), ['dis1']);
});

test('Inventory activation verifies ownership, equips cosmetics, replaces same-slot item, and supports deactivation', () => {
  const inv: UserInventoryItem[] = [
    {
      itemId: 'badge_1',
      userId: 'u1',
      purchaseId: 'p1',
      itemName: 'Genius Badge',
      itemDescription: 'Badge 1',
      itemImage: '/store-images/store_academic_badge_1794981265688.jpg',
      category: 'Exclusive Badges',
      effectSlot: 'badge',
      effectKey: 'genius',
      xpSpent: 500,
      purchasedAt: '2026-01-02T00:00:00.000Z',
      purchasedAtMs: 1767312000000,
      isActive: false,
    },
    {
      itemId: 'badge_2',
      userId: 'u1',
      purchaseId: 'p2',
      itemName: 'Legendary Learner Badge',
      itemDescription: 'Badge 2',
      itemImage: '/store-images/store_academic_badge_1794981265688.jpg',
      category: 'Exclusive Badges',
      effectSlot: 'badge',
      effectKey: 'legendary_learner',
      xpSpent: 2000,
      purchasedAt: '2026-01-03T00:00:00.000Z',
      purchasedAtMs: 1767398400000,
      isActive: false,
    },
  ];

  const unowned = computeEquippedRewardsUpdate({}, inv, 'not_owned_crown', true);
  assert.equal(unowned.valid, false);

  const eq1 = computeEquippedRewardsUpdate({}, inv, 'badge_1', true);
  assert.equal(eq1.valid, true);
  assert.equal(eq1.nextEquipped.badgeId, 'badge_1');
  assert.equal(eq1.nextEquipped.badgeLabel, 'Genius Badge');
  assert.deepEqual(eq1.deactivatedItemIds, []);

  const eq2 = computeEquippedRewardsUpdate(eq1.nextEquipped, inv, 'badge_2', true);
  assert.equal(eq2.valid, true);
  assert.equal(eq2.nextEquipped.badgeId, 'badge_2');
  assert.equal(eq2.nextEquipped.badgeLabel, 'Legendary Learner Badge');
  assert.deepEqual(eq2.deactivatedItemIds, ['badge_1']);

  const styles = getRewardVisualStyles(eq2.nextEquipped);
  assert.equal(styles.badgeLabel, 'Legendary Learner Badge');

  const deact = computeEquippedRewardsUpdate(eq2.nextEquipped, inv, 'badge_2', false);
  assert.equal(deact.valid, true);
  assert.equal(deact.nextEquipped.badgeId, undefined);
  assert.equal(deact.nextEquipped.badgeLabel, undefined);
});

test('mergeXpTransactionHistory preserves earned and spent XP entries in reverse chronological order', () => {
  const earned: XpEventRecord[] = [
    {
      id: 'ev1',
      userId: 'u1',
      activityType: 'quiz_completed',
      points: 100,
      referenceId: 'quiz_1',
      description: 'Completed Physics Mock Quiz',
      createdAt: '2026-02-01T10:00:00.000Z',
      createdAtMs: 2000,
    },
  ];
  const spent: XpTransactionRecord[] = [
    {
      id: 'tx1',
      userId: 'u1',
      type: 'spend',
      xpAmount: 500,
      previousBalance: 2500,
      newBalance: 2000,
      itemId: 'reward_premium_digital_notes',
      itemName: 'Premium Digital Notes',
      category: 'Premium Study Materials',
      createdAt: '2026-02-02T10:00:00.000Z',
      createdAtMs: 5000,
    },
  ];

  const merged = mergeXpTransactionHistory(earned, spent);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].type, 'spend');
  assert.equal(merged[0].xpDelta, -500);
  assert.equal(merged[0].previousBalance, 2500);
  assert.equal(merged[0].newBalance, 2000);
  assert.equal(merged[1].type, 'earn');
  assert.equal(merged[1].xpDelta, 100);
});

test('All 6 Avatar Store tiers unlock accurately, toggle activation state, and map to distinct container shapes', () => {
  const expectedTiers: Array<{
    id: string;
    priceXp: number;
    shapeName: string;
    animated: boolean;
  }> = [
    { id: 'avatar_basic', priceXp: 0, shapeName: 'circle', animated: false },
    { id: 'avatar_premium', priceXp: 500, shapeName: 'octagon', animated: false },
    { id: 'avatar_gaming', priceXp: 1000, shapeName: 'controller_hud', animated: false },
    { id: 'avatar_developer', priceXp: 2000, shapeName: 'hex_terminal', animated: false },
    { id: 'avatar_cyber_tech', priceXp: 3000, shapeName: 'cyber_chamfer', animated: true },
    { id: 'avatar_legendary', priceXp: 5000, shapeName: 'legendary_prism', animated: true },
  ];

  let userXp = 12000;
  const ownedIds: string[] = [];
  const inventory: UserInventoryItem[] = [];

  for (const tier of expectedTiers) {
    const item = INITIAL_XP_STORE_ITEMS.find((i) => i.id === tier.id)!;
    assert.ok(item, `Missing avatar tier ${tier.id}`);
    assert.equal(item.priceXp, tier.priceXp);
    assert.equal(item.effectSlot, 'avatar');

    const eligibility = evaluatePurchaseEligibility({
      userXp,
      item,
      ownedItemIds: ownedIds,
    });
    assert.equal(eligibility.allowed, true, `Eligibility failed for ${tier.id}`);
    assert.equal(eligibility.remainingBalance, userXp - tier.priceXp);
    userXp = eligibility.remainingBalance;
    ownedIds.push(item.id);

    inventory.push({
      itemId: item.id,
      userId: 'u_avatar_tester',
      purchaseId: `pur_${item.id}`,
      itemName: item.name,
      itemDescription: item.description,
      itemImage: item.imageUrl,
      category: item.category,
      effectSlot: 'avatar',
      effectKey: item.effectKey,
      xpSpent: item.priceXp,
      purchasedAt: '2026-04-01T00:00:00.000Z',
      purchasedAtMs: 1775001600000,
      isActive: false,
    });

    const profile = resolveAvatarVisualProfile(item.effectKey);
    assert.equal(profile.shapeName, tier.shapeName);
    assert.equal(profile.animated, tier.animated);
    assert.ok(profile.clipPath.length > 10);
  }

  // Exact balance left after buying 0 + 500 + 1000 + 2000 + 3000 + 5000 = 11500
  assert.equal(userXp, 500);

  // Duplicate purchase of 3,000 XP Cyber Tech Avatar must be blocked
  const cyberItem = INITIAL_XP_STORE_ITEMS.find((i) => i.id === 'avatar_cyber_tech')!;
  const dupCyber = evaluatePurchaseEligibility({
    userXp: 10000,
    item: cyberItem,
    ownedItemIds: ownedIds,
  });
  assert.equal(dupCyber.allowed, false);
  assert.equal(dupCyber.code, 'ALREADY_OWNED');

  // Activate Cyber Tech Avatar -> switches equipped avatar & deactivates none initially
  const eqCyber = computeEquippedRewardsUpdate({}, inventory, 'avatar_cyber_tech', true);
  assert.equal(eqCyber.valid, true);
  assert.equal(eqCyber.nextEquipped.avatarId, 'avatar_cyber_tech');
  assert.equal(eqCyber.nextEquipped.avatarKey, 'cyber_tech_avatar');

  // Switch to Legendary Avatar -> automatically deactivates avatar_cyber_tech
  const eqLegend = computeEquippedRewardsUpdate(eqCyber.nextEquipped, inventory, 'avatar_legendary', true);
  assert.equal(eqLegend.valid, true);
  assert.equal(eqLegend.nextEquipped.avatarId, 'avatar_legendary');
  assert.equal(eqLegend.nextEquipped.avatarKey, 'legendary_avatar');
  assert.deepEqual(eqLegend.deactivatedItemIds, ['avatar_cyber_tech']);

  // Deactivate Legendary Avatar -> reverts to default basic circle
  const deactLegend = computeEquippedRewardsUpdate(eqLegend.nextEquipped, inventory, 'avatar_legendary', false);
  assert.equal(deactLegend.valid, true);
  assert.equal(deactLegend.nextEquipped.avatarId, undefined);
  assert.equal(deactLegend.nextEquipped.avatarKey, undefined);
  assert.equal(resolveAvatarVisualProfile(deactLegend.nextEquipped).shapeName, 'circle');

  // Negative XP price rejection guard
  const invalidPrice = validateStoreItemInput({
    name: 'Broken Item',
    description: 'Negative XP test item',
    priceXp: -100,
    category: 'Profile Customization',
    availability: 'unlimited',
    stockQuantity: null,
    status: 'published',
    imageUrl: 'https://firebasestorage.googleapis.com/v0/b/app/o/cover.png',
  });
  assert.equal(invalidPrice.valid, false);
});

