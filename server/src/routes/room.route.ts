import { Router } from 'express';
import { roomController } from '../controllers/room.controller';
import { authenticate, authorizeStaff } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { roomSchema, roomUpdateSchema } from '../validations/resource.validation';

const router = Router();

// API lấy tiện ích có thể public, nhưng để trong này cũng được
router.get('/amenities', roomController.getAmenities);
router.get('/types', roomController.getRoomTypes);
router.get('/:id', roomController.getById);

// Các API dưới đây yêu cầu quyền LANDLORD
router.use(authenticate, authorizeStaff('PROPERTIES_ROOMS'));

router.post('/', validate(roomSchema), roomController.create);
router.patch('/:id', validate(roomUpdateSchema), roomController.update);
router.get('/property/:propertyId', roomController.getByProperty);
router.delete('/:id', roomController.delete);

export default router;