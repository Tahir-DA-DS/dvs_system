import { Router } from 'express';
import { Student, Tutor, ClassRecord } from './models.js';   // CHANGED: added ClassRecord
import { requireAdmin } from './auth.js';

const router = Router();

// ── List students (PUBLIC, used by the class-record page) ──
router.get('/', async (_req, res) => {
  const students = await Student.find().sort({ name: 1 });
  res.json(students);
});

// ── Create student (ADMIN ONLY) ──
router.post('/', requireAdmin, async (req, res) => {
  try {
    const { name, classLevel, enrolledSubjects } = req.body;
    if (!name || !classLevel)
      return res.status(400).json({ message: 'Missing required fields' });

    const safeName = name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const existing = await Student.findOne({ name: { $regex: `^${safeName}$`, $options: 'i' } });
    if (existing)
      return res.status(409).json({ message: `A student named "${name}" already exists` });

    const student = await Student.create({
      name: name.trim(),
      classLevel,
      enrolledSubjects: enrolledSubjects || []
    });
    res.status(201).json(student);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ── Suggest tutors (ADMIN ONLY) ──
router.post('/suggest-tutors', requireAdmin, async (req, res) => {
  try {
    const { subjects } = req.body;
    if (!Array.isArray(subjects) || subjects.length === 0)
      return res.status(400).json({ message: 'subjects must be an array' });
    const tutors = await Tutor.find({ subjects: { $in: subjects } }).select('name subjects').sort({ name: 1 });
    res.json(tutors);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ── Update student (ADMIN ONLY) ──
router.put('/:id', requireAdmin, async (req, res) => {
  try {
    const { name, classLevel, enrolledSubjects } = req.body;
    if (!name || !classLevel)
      return res.status(400).json({ message: 'Missing required fields' });

    const safeName = name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const existing = await Student.findOne({
      name: { $regex: `^${safeName}$`, $options: 'i' },
      _id: { $ne: req.params.id }
    });
    if (existing)
      return res.status(409).json({ message: `A student named "${name}" already exists` });

    const student = await Student.findByIdAndUpdate(
      req.params.id,
      { name: name.trim(), classLevel, enrolledSubjects: enrolledSubjects || [] },
      { new: true }
    );
    if (!student) return res.status(404).json({ message: 'Student not found' });
    res.json(student);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ── Delete student (ADMIN ONLY) ──  CHANGED: warns if the student has class records
router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) return res.status(404).json({ message: 'Student not found' });

    const recordCount = await ClassRecord.countDocuments({ studentId: student._id });
    if (recordCount > 0 && req.query.force !== 'true') {
      return res.status(409).json({
        hasRecords: true,
        recordCount,
        message: `"${student.name}" has ${recordCount} class record(s).`
      });
    }

    await student.deleteOne();
    res.json({ message: `Student "${student.name}" deleted successfully` });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;