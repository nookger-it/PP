import { PrismaClient, RoleType, TaskCategory, InputType } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding Fresh Food Duty database...");

  // 1. Departments
  const deptDefs = [
    { code: "MEAT", name: "Meat", color: "#dc2626", sortOrder: 1 },
    { code: "SEAFOOD", name: "Seafood", color: "#0284c7", sortOrder: 2 },
    { code: "PRODUCE", name: "Produce", color: "#16a34a", sortOrder: 3 },
    { code: "BAKERY", name: "Bakery", color: "#d97706", sortOrder: 4 },
    { code: "DECILA", name: "Decila (อาหารพร้อมทาน)", color: "#9333ea", sortOrder: 5 },
    { code: "COMMON", name: "พื้นที่ส่วนกลาง / หน้าร้าน / หลังร้าน", color: "#475569", sortOrder: 6 },
  ];

  const depts: Record<string, { id: string; code: string; name: string }> = {};
  for (const d of deptDefs) {
    const rec = await prisma.department.upsert({
      where: { code: d.code },
      update: { name: d.name, color: d.color, sortOrder: d.sortOrder },
      create: d,
    });
    depts[d.code] = rec;
  }

  // 2. Users (Default PINs for quick testing & switch on mobile/tablet/PC)
  const userDefs = [
    {
      employeeCode: "MGR01",
      name: "คุณวิชัย (ผู้จัดการ/ดิวตี้)",
      pin: "1111",
      roles: [RoleType.MANAGER, RoleType.DUTY, RoleType.STAFF],
      departmentId: depts.COMMON.id,
    },
    {
      employeeCode: "DTY01",
      name: "คุณสมชาย (ดิวตี้)",
      pin: "2222",
      roles: [RoleType.DUTY, RoleType.STAFF],
      departmentId: depts.COMMON.id,
    },
    {
      employeeCode: "STF01",
      name: "บอย (Meat)",
      pin: "3333",
      roles: [RoleType.STAFF],
      departmentId: depts.MEAT.id,
    },
    {
      employeeCode: "STF02",
      name: "นุ่น (Seafood)",
      pin: "4444",
      roles: [RoleType.STAFF],
      departmentId: depts.SEAFOOD.id,
    },
    {
      employeeCode: "STF03",
      name: "ต้น (Produce)",
      pin: "5555",
      roles: [RoleType.STAFF],
      departmentId: depts.PRODUCE.id,
    },
    {
      employeeCode: "STF04",
      name: "เมย์ (Bakery)",
      pin: "6666",
      roles: [RoleType.STAFF],
      departmentId: depts.BAKERY.id,
    },
    {
      employeeCode: "STF05",
      name: "แอน (Decila)",
      pin: "7777",
      roles: [RoleType.STAFF],
      departmentId: depts.DECILA.id,
    },
  ];

  for (const u of userDefs) {
    await prisma.user.upsert({
      where: { employeeCode: u.employeeCode },
      update: {
        name: u.name,
        roles: u.roles,
        departmentId: u.departmentId,
        isActive: true,
      },
      create: u,
    });
  }

  // 3. Inspection Points: 20 Meat Tables (customizable in Settings)
  const meatTableNames = [
    "Meat 01 - หมูสดหน้าตู้ A",
    "Meat 02 - หมูสดหน้าตู้ B",
    "Meat 03 - หมูสไลซ์/แพ็ค",
    "Meat 04 - หมูบด/เครื่องใน",
    "Meat 05 - ซี่โครง/กระดูกหมู",
    "Meat 06 - ไก่สดทั้งตัว",
    "Meat 07 - อกไก่/สันในไก่",
    "Meat 08 - น่อง/สะโพกไก่",
    "Meat 09 - ปีกไก่/เครื่องในไก่",
    "Meat 10 - เนื้อวัวสดไทย",
    "Meat 11 - เนื้อวัวนำเข้า/สเต็ก",
    "Meat 12 - เนื้อบด/ชาบู",
    "Meat 13 - หมูหมัก/ไก่หมัก",
    "Meat 14 - ไส้กรอก/แปรรูปแช่เย็น",
    "Meat 15 - โต๊ะโปรโมชันหน้าแผนก",
    "Meat 16 - ตู้แช่เสริม Meat A",
    "Meat 17 - ตู้แช่เสริม Meat B",
    "Meat 18 - ตู้แช่สินค้าป้ายเหลือง/RTC",
    "Meat 19 - ตู้แช่สำรองหลังร้าน A",
    "Meat 20 - ตู้แช่สำรองหลังร้าน B",
  ];

  for (let i = 0; i < meatTableNames.length; i++) {
    const num = String(i + 1).padStart(2, "0");
    await prisma.inspectionPoint.upsert({
      where: { code: `MEAT-${num}` },
      update: {
        name: meatTableNames[i],
        sortOrder: i + 1,
      },
      create: {
        code: `MEAT-${num}`,
        name: meatTableNames[i],
        departmentId: depts.MEAT.id,
        pointType: "MEAT_TABLE",
        minTemp: 0,
        maxTemp: 4,
        sopNote: "เกณฑ์มาตรฐานเบื้องต้น 0°C – 4°C (แก้ไขแยกตามโต๊ะได้ในหน้าตั้งค่า)",
        sortOrder: i + 1,
        isActive: true,
      },
    });
  }

  // 4. Checklist Templates (All 23 items from Markdown.md)
  type TemplateDef = {
    code: string;
    title: string;
    description: string;
    category: TaskCategory;
    inputType: InputType;
    targetTimeStr: string | null;
    allowMultipleRounds?: boolean;
    sortOrder: number;
    subItems: { label: string; deptCode: string }[];
  };

  const templates: TemplateDef[] = [
    {
      code: "T01_MEAT_TEMP",
      title: "ตรวจอุณหภูมิทุกโต๊ะ Meat",
      description: "บันทึกค่าอุณหภูมิจริง (°C) แยกรายโต๊ะตามลำดับเดินตรวจในหน้าอุณหภูมิ Meat",
      category: TaskCategory.MORNING,
      inputType: InputType.TEMPERATURE_GRID,
      targetTimeStr: "07:00",
      sortOrder: 1,
      subItems: [{ label: "ตรวจครบทุกโต๊ะ Meat (~20 โต๊ะ)", deptCode: "MEAT" }],
    },
    {
      code: "T02_TRASH_BAG",
      title: "ใส่ถุงขยะ",
      description: "ตรวจสอบและใส่ถุงขยะให้ครบแยกแต่ละแผนก",
      category: TaskCategory.MORNING,
      inputType: InputType.STANDARD,
      targetTimeStr: "07:00",
      sortOrder: 2,
      subItems: [
        { label: "ใส่ถุงขยะ - Meat", deptCode: "MEAT" },
        { label: "ใส่ถุงขยะ - Seafood", deptCode: "SEAFOOD" },
        { label: "ใส่ถุงขยะ - Produce", deptCode: "PRODUCE" },
        { label: "ใส่ถุงขยะ - Bakery", deptCode: "BAKERY" },
        { label: "ใส่ถุงขยะ - Decila", deptCode: "DECILA" },
      ],
    },
    {
      code: "T03_STOCK_ADJUST",
      title: "ปรับสต็อกตอนเช้า หมูและไก่",
      description: "ปรับสต็อกช่วงเช้าแยกหมูและไก่ พร้อมหมายเหตุ",
      category: TaskCategory.MORNING,
      inputType: InputType.STANDARD,
      targetTimeStr: "07:30",
      sortOrder: 3,
      subItems: [
        { label: "ปรับสต็อกหมู (Meat)", deptCode: "MEAT" },
        { label: "ปรับสต็อกไก่ (Meat)", deptCode: "MEAT" },
      ],
    },
    {
      code: "T04_ROAST_CHICKEN",
      title: "ไก่ย่าง (ก่อน 07:00)",
      description: "ตรวจสอบความพร้อมและบันทึกเวลาเสร็จก่อน 07:00 น.",
      category: TaskCategory.MORNING,
      inputType: InputType.TIME_LOG,
      targetTimeStr: "07:00",
      sortOrder: 4,
      subItems: [{ label: "จุดงานไก่ย่าง", deptCode: "DECILA" }],
    },
    {
      code: "T05_SALMON_BAR",
      title: "ติดบาร์แซลมอน และลงปลาแซลมอนตัว น้ำจิ้ม และราคา",
      description: "ตรวจสอบรายการย่อยของบาร์แซลมอนให้ครบถ้วน",
      category: TaskCategory.MORNING,
      inputType: InputType.STANDARD,
      targetTimeStr: "07:30",
      sortOrder: 5,
      subItems: [
        { label: "ติดบาร์แซลมอน", deptCode: "SEAFOOD" },
        { label: "ลงปลาแซลมอนตัว", deptCode: "SEAFOOD" },
        { label: "ลงน้ำจิ้มและตรวจป้ายราคาแซลมอน", deptCode: "SEAFOOD" },
      ],
    },
    {
      code: "T06_DISPLAY_POSET",
      title: "ตรวจ Display ตามโพเซต",
      description: "จัดวางตรงตามโพเซต หากจุดไหนของไม่ครบให้สั่งเติมเพิ่มทันที",
      category: TaskCategory.MORNING,
      inputType: InputType.STANDARD,
      targetTimeStr: "08:00",
      sortOrder: 6,
      subItems: [
        { label: "Display ตามโพเซต - Seafood", deptCode: "SEAFOOD" },
        { label: "Display ตามโพเซต - Meat", deptCode: "MEAT" },
        { label: "Display ตามโพเซต - Produce", deptCode: "PRODUCE" },
      ],
    },
    {
      code: "T07_REPLENISH",
      title: "ตรวจและเติมสินค้าจุดที่ยังไม่ครบ",
      description: "ระบุจุดที่ของขาด มอบหมายน้องเติม และตรวจยืนยันหลังเติม",
      category: TaskCategory.INTRADAY,
      inputType: InputType.STANDARD,
      targetTimeStr: "09:00",
      allowMultipleRounds: true,
      sortOrder: 7,
      subItems: [
        { label: "เติมสินค้า - Meat", deptCode: "MEAT" },
        { label: "เติมสินค้า - Seafood", deptCode: "SEAFOOD" },
        { label: "เติมสินค้า - Produce", deptCode: "PRODUCE" },
      ],
    },
    {
      code: "T08_PRICE_TAG",
      title: "ตรวจป้ายราคา",
      description: "ตรวจสอบความถูกต้องและครบถ้วนของป้ายราคาแยกตามแผนก",
      category: TaskCategory.MORNING,
      inputType: InputType.STANDARD,
      targetTimeStr: "08:00",
      sortOrder: 8,
      subItems: [
        { label: "ป้ายราคา - Meat", deptCode: "MEAT" },
        { label: "ป้ายราคา - Seafood", deptCode: "SEAFOOD" },
        { label: "ป้ายราคา - Produce", deptCode: "PRODUCE" },
      ],
    },
    {
      code: "T09_BAKERY_EXPIRY",
      title: "ตรวจป้ายหมดอายุในตู้เย็น Bakery",
      description: "ตรวจป้ายวันหมดอายุในตู้เย็นแผนกเบเกอรี่แยกตามตู้/จุดตรวจ",
      category: TaskCategory.MORNING,
      inputType: InputType.STANDARD,
      targetTimeStr: "08:00",
      sortOrder: 9,
      subItems: [
        { label: "ตู้เย็น Bakery จุดที่ 1 (เค้ก/ขนมแช่เย็น)", deptCode: "BAKERY" },
        { label: "ตู้เย็น Bakery จุดที่ 2 (วัตถุดิบ/สต็อก)", deptCode: "BAKERY" },
      ],
    },
    {
      code: "T10_QUALITY_ALL",
      title: "ตรวจคุณภาพสินค้าทุกจุด",
      description: "ไล่ตรวจความสดและคุณภาพสินค้าตาม SOP ทุกแผนก",
      category: TaskCategory.MORNING,
      inputType: InputType.STANDARD,
      targetTimeStr: "08:30",
      sortOrder: 10,
      subItems: [
        { label: "คุณภาพสินค้า - Meat", deptCode: "MEAT" },
        { label: "คุณภาพสินค้า - Seafood", deptCode: "SEAFOOD" },
        { label: "คุณภาพสินค้า - Produce", deptCode: "PRODUCE" },
        { label: "คุณภาพสินค้า - Bakery", deptCode: "BAKERY" },
        { label: "คุณภาพสินค้า - Decila", deptCode: "DECILA" },
      ],
    },
    {
      code: "T11_CLEANING",
      title: "ตรวจความสะอาดทุกจุด",
      description: "ตรวจความสะอาดทุกแผนกและพื้นที่ (รองรับตรวจซ้ำเป็นรอบระหว่างวัน)",
      category: TaskCategory.INTRADAY,
      inputType: InputType.STANDARD,
      targetTimeStr: "09:00",
      allowMultipleRounds: true,
      sortOrder: 11,
      subItems: [
        { label: "ความสะอาด - Meat", deptCode: "MEAT" },
        { label: "ความสะอาด - Seafood", deptCode: "SEAFOOD" },
        { label: "ความสะอาด - Produce", deptCode: "PRODUCE" },
        { label: "ความสะอาด - Bakery", deptCode: "BAKERY" },
        { label: "ความสะอาด - Decila", deptCode: "DECILA" },
      ],
    },
    {
      code: "T12_FRONT_DIRT",
      title: "เดินตรวจความสกปรกหน้าร้าน",
      description: "เดินตรวจพื้นที่หน้าร้านเรื่องความสกปรก คราบน้ำ และมอบหมายแก้ไข",
      category: TaskCategory.MORNING,
      inputType: InputType.STANDARD,
      targetTimeStr: "08:30",
      sortOrder: 12,
      subItems: [{ label: "พื้นที่หน้าร้านอาหารสดทั้งหมด", deptCode: "COMMON" }],
    },
    {
      code: "T13_SMELL_CHECK",
      title: "ตรวจกลิ่นภายในแผนก",
      description: "ประเมินกลิ่น (ปกติ/ผิดปกติ) พร้อมระบุตำแหน่งหากพบกลิ่นไม่พึงประสงค์",
      category: TaskCategory.MORNING,
      inputType: InputType.SMELL_CHECK,
      targetTimeStr: "08:30",
      sortOrder: 13,
      subItems: [
        { label: "ตรวจกลิ่น - Meat", deptCode: "MEAT" },
        { label: "ตรวจกลิ่น - Seafood", deptCode: "SEAFOOD" },
        { label: "ตรวจกลิ่น - Produce", deptCode: "PRODUCE" },
        { label: "ตรวจกลิ่น - Bakery", deptCode: "BAKERY" },
        { label: "ตรวจกลิ่น - Decila", deptCode: "DECILA" },
      ],
    },
    {
      code: "T14_DUMP_TRASH",
      title: "ทิ้งขยะ (08:00)",
      description: "นำขยะไปทิ้งตามจุดที่กำหนด บันทึกผู้ทำและเวลาเสร็จ",
      category: TaskCategory.MORNING,
      inputType: InputType.TIME_LOG,
      targetTimeStr: "08:00",
      sortOrder: 14,
      subItems: [{ label: "จุดทิ้งขยะแผนกอาหารสด", deptCode: "COMMON" }],
    },
    {
      code: "T15_BACKROOM_EXPIRY",
      title: "ตรวจสินค้าหมดอายุหลังร้าน",
      description: "เดินหลังร้านตรวจวันหมดอายุของสต็อกและวัตถุดิบ",
      category: TaskCategory.MORNING,
      inputType: InputType.STANDARD,
      targetTimeStr: "09:00",
      sortOrder: 15,
      subItems: [{ label: "สต็อกและห้องเย็นหลังร้าน", deptCode: "COMMON" }],
    },
    {
      code: "T16_BACKROOM_TIDY",
      title: "ตรวจความเรียบร้อยหลังร้าน",
      description: "ตรวจการจัดวาง ความสะอาด และความปลอดภัยทุกจุดหลังร้าน",
      category: TaskCategory.MORNING,
      inputType: InputType.STANDARD,
      targetTimeStr: "09:00",
      sortOrder: 16,
      subItems: [{ label: "พื้นที่หลังร้านทุกจุด", deptCode: "COMMON" }],
    },
    {
      code: "T17_SEAL_BASKET",
      title: "ซีนตะกร้าเพื่อคืนคลังส่วนกลาง",
      description: "งานของ Meat มอบหมายน้องซีนตะกร้า แจ้งเสร็จ และดิวตี้ตรวจยืนยันตามขั้นตอนสาขา",
      category: TaskCategory.INTRADAY,
      inputType: InputType.STANDARD,
      targetTimeStr: "11:00",
      allowMultipleRounds: true,
      sortOrder: 17,
      subItems: [{ label: "ซีนตะกร้า Meat คืนคลังส่วนกลาง", deptCode: "MEAT" }],
    },
    {
      code: "T18_GAP_SCAN",
      title: "ยิง Gap scan",
      description: "ยิง Gap scan ตามขอบเขตของสาขา (ปรับเวลาเป้าหมายได้ในตั้งค่า)",
      category: TaskCategory.MORNING,
      inputType: InputType.STANDARD,
      targetTimeStr: "10:00",
      sortOrder: 18,
      subItems: [{ label: "ยิง Gap scan แผนกอาหารสด", deptCode: "COMMON" }],
    },
    {
      code: "T19_PACK_RTC",
      title: "เร่งแพ็คสินค้าทำ RTC",
      description: "มอบหมายและติดตามการแพ็คสินค้าทำป้ายเหลือง/RTC จนเสร็จ",
      category: TaskCategory.MORNING,
      inputType: InputType.STANDARD,
      targetTimeStr: "10:30",
      sortOrder: 19,
      subItems: [
        { label: "แพ็คสินค้า RTC - Meat", deptCode: "MEAT" },
        { label: "แพ็คสินค้า RTC - Seafood", deptCode: "SEAFOOD" },
        { label: "แพ็คสินค้า RTC - Produce", deptCode: "PRODUCE" },
      ],
    },
    {
      code: "T20_SAFE_COUNT",
      title: "นับเซฟ (เฉพาะผู้จัดการ)",
      description: "บันทึกเวลาเริ่ม-เสร็จ และระบุผู้ดูแลหน้างานแทนในหน้างานนับเซฟ",
      category: TaskCategory.MANAGER_ONLY,
      inputType: InputType.SAFE_COUNT,
      targetTimeStr: null,
      sortOrder: 20,
      subItems: [{ label: "นับเซฟประจำรอบผู้จัดการ", deptCode: "COMMON" }],
    },
    {
      code: "T21_POWER_BI",
      title: "ส่ง Power BI",
      description: "บันทึกเวลาส่งและแนบหลักฐานเมื่อจำเป็น (ปรับเวลาเป้าหมายได้ในตั้งค่า)",
      category: TaskCategory.MORNING,
      inputType: InputType.TIME_LOG,
      targetTimeStr: "11:00",
      sortOrder: 21,
      subItems: [{ label: "ส่งรายงาน Power BI", deptCode: "COMMON" }],
    },
    {
      code: "T22_BAKERY_REPORT",
      title: "ส่งงานเบเกอรี่",
      description: "ส่งงานเบเกอรี่พร้อมบันทึกเวลาส่งและหลักฐานเมื่อจำเป็น",
      category: TaskCategory.MORNING,
      inputType: InputType.TIME_LOG,
      targetTimeStr: "11:30",
      sortOrder: 22,
      subItems: [{ label: "ส่งงานแผนก Bakery", deptCode: "BAKERY" }],
    },
    {
      code: "T23_AUTOMEAT",
      title: "ลง Automeat (ช่วงเที่ยง)",
      description: "บันทึกสถานะและเวลาลง Automeat เป้าหมายเริ่มต้น 12:00 น.",
      category: TaskCategory.MORNING,
      inputType: InputType.TIME_LOG,
      targetTimeStr: "12:00",
      sortOrder: 23,
      subItems: [{ label: "ลงข้อมูล Automeat", deptCode: "MEAT" }],
    },
  ];

  for (const t of templates) {
    const existing = await prisma.checklistTemplate.findUnique({
      where: { code: t.code },
      include: { subItems: true },
    });

    if (!existing) {
      await prisma.checklistTemplate.create({
        data: {
          code: t.code,
          title: t.title,
          description: t.description,
          category: t.category,
          inputType: t.inputType,
          targetTimeStr: t.targetTimeStr,
          allowMultipleRounds: t.allowMultipleRounds ?? false,
          sortOrder: t.sortOrder,
          isActive: true,
          subItems: {
            create: t.subItems.map((s, idx) => ({
              label: s.label,
              departmentId: depts[s.deptCode]?.id ?? null,
              sortOrder: idx + 1,
            })),
          },
        },
      });
    }
  }

  console.log("Seed completed successfully!");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
