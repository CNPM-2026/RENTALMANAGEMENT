import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { postController } from '../controllers/post.controller';
import { authenticate, authenticateOptional, AuthRequest } from '../middlewares/auth.middleware';
import { upload, validateUploadedImages } from '../config/multer';
import { validate } from '../middlewares/validate.middleware';
import { searchPostBodySchema, searchPostGetQuerySchema } from '../validations/post.validation';
import { postWriteSchema, postUpdateSchema } from '../validations/resource.validation';
import { AppError } from '../utils/AppError';
import { NextFunction, Response } from 'express';

const router = Router();

// Nhân viên của chủ trọ chỉ được quản lý tin đăng khi có quyền PROPERTIES_ROOMS,
// giống các route phòng/nhà trọ. Tin ở ghép (FIND_ROOMMATE) của người thuê không bị chặn.
const requireStaffPostPermission = (req: AuthRequest, res: Response, next: NextFunction) => {
  const user = req.user;
  const isTenantRoommateScope =
    user?.role === 'TENANT' &&
    (req.query.scope === 'tenant' || (req.method === 'POST' && req.body?.postType === 'FIND_ROOMMATE'));
  if (user?.landlordId && !isTenantRoommateScope && !user.staffPermissions?.includes('PROPERTIES_ROOMS')) {
    return next(new AppError('Bạn không có quyền quản lý tin đăng của nhà trọ này', 403));
  }
  return next();
};

const postWriteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // limit each IP to 30 write requests per window
  standardHeaders: true,
  legacyHeaders: false,
});

router.get('/', postController.getApprovedPosts);
// GET chỉ nhận filter thường. Toạ độ là dữ liệu nhạy cảm nên đi qua POST body
// để không bị lộ trong URL (access log, browser history, referer).
router.post('/search', validate(searchPostBodySchema), postController.searchByLocation);
router.get('/search', validate(searchPostGetQuerySchema, 'query'), postController.search);
router.get('/my-posts', authenticate, postController.getMyPosts);
router.get('/:id', authenticateOptional, postController.getById);
router.post(
  '/',
  postWriteLimiter,
  authenticate,
  upload.array('images', 10),
  requireStaffPostPermission,
  validateUploadedImages,
  validate(postWriteSchema),
  postController.create
);
router.put(
  '/:id',
  postWriteLimiter,
  authenticate,
  upload.array('images', 10),
  requireStaffPostPermission,
  validateUploadedImages,
  validate(postUpdateSchema),
  postController.update
);
router.delete('/:id', authenticate, requireStaffPostPermission, postController.delete);
export default router;