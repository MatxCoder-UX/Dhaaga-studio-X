import mongoose from 'mongoose';
import ProductCategoryRequest from '../models/ProductCategoryRequest.js';
import productDepartments from '../data/productDepartments.js';

const slugify = (value) => value
  .toLowerCase()
  .trim()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');

const normalizeLabel = (value) => value.toLowerCase().replace(/[^a-z0-9]/g, '');

export const createProductCategoryRequest = async (req, res, next) => {
  try {
    const departmentName = typeof req.body?.departmentName === 'string' ? req.body.departmentName.trim() : '';
    const subcategoryName = typeof req.body?.subcategoryName === 'string' ? req.body.subcategoryName.trim() : '';
    if (departmentName.length < 2 || departmentName.length > 60 || subcategoryName.length < 2 || subcategoryName.length > 60) {
      return res.status(400).json({ message: 'Enter a category and subcategory using 2 to 60 characters each.' });
    }
    const requestedDepartmentSlug = slugify(departmentName);
    const requestedSubcategorySlug = slugify(subcategoryName);
    if (!requestedDepartmentSlug || !requestedSubcategorySlug
      || requestedDepartmentSlug.length > 64 || requestedSubcategorySlug.length > 64) {
      return res.status(400).json({ message: 'Category names must contain letters or numbers.' });
    }

    const existingDepartment = productDepartments.find(({ slug, name }) => (
      slug === requestedDepartmentSlug || normalizeLabel(name) === normalizeLabel(departmentName)
    ));
    const departmentSlug = existingDepartment?.slug || requestedDepartmentSlug;
    const matchingSubcategory = existingDepartment?.subcategories.find(({ slug, name }) => (
      slug === requestedSubcategorySlug || normalizeLabel(name) === normalizeLabel(subcategoryName)
    ));
    const subcategorySlug = matchingSubcategory?.slug || requestedSubcategorySlug;
    const canonicalDepartmentName = existingDepartment?.name || departmentName;
    if (matchingSubcategory) {
      return res.status(409).json({ message: 'That category and subcategory are already available.' });
    }
    const duplicate = await ProductCategoryRequest.exists({
      departmentSlug,
      subcategorySlug,
      status: { $in: ['pending', 'approved'] },
    });
    if (duplicate) return res.status(409).json({ message: 'That category and subcategory are already submitted or approved.' });

    const request = await ProductCategoryRequest.create({
      seller: req.user._id,
      departmentName: canonicalDepartmentName,
      departmentSlug,
      subcategoryName,
      subcategorySlug,
    });
    return res.status(201).json({
      message: 'Category request sent to the administrator for approval.',
      request,
    });
  } catch (error) {
    return next(error);
  }
};

export const getSellerProductCategoryRequests = async (req, res, next) => {
  try {
    const requests = await ProductCategoryRequest.find({ seller: req.user._id })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return res.status(200).json(requests);
  } catch (error) {
    return next(error);
  }
};

export const getAdminProductCategoryRequests = async (_req, res, next) => {
  try {
    const requests = await ProductCategoryRequest.find({ status: 'pending' })
      .populate('seller', 'name email accountCode')
      .sort({ createdAt: 1 })
      .limit(200)
      .lean();
    return res.status(200).json(requests);
  } catch (error) {
    return next(error);
  }
};

export const reviewProductCategoryRequest = async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Select a valid category request.' });
  }
  const status = req.body?.status;
  const reviewNote = typeof req.body?.reviewNote === 'string' ? req.body.reviewNote.trim() : '';
  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ message: 'Choose approve or reject for this category request.' });
  }
  if (reviewNote.length > 500) {
    return res.status(400).json({ message: 'Review notes must be 500 characters or fewer.' });
  }

  try {
    const request = await ProductCategoryRequest.findOneAndUpdate(
      { _id: req.params.id, status: 'pending' },
      {
        $set: {
          status,
          reviewNote,
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
        },
      },
      { new: true, runValidators: true },
    ).populate('seller', 'name email accountCode');
    if (!request) return res.status(404).json({ message: 'This category request is no longer pending.' });
    return res.status(200).json({
      message: status === 'approved' ? 'Category approved and available to sellers.' : 'Category request rejected.',
      request,
    });
  } catch (error) {
    return next(error);
  }
};
