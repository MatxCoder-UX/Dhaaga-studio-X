import ProductCategoryRequest from '../models/ProductCategoryRequest.js';
import productDepartments from '../data/productDepartments.js';

export const getApprovedProductDepartments = async () => {
  const requests = await ProductCategoryRequest.find({ status: 'approved' })
    .select('departmentName departmentSlug subcategoryName subcategorySlug')
    .sort({ departmentName: 1, subcategoryName: 1 })
    .lean();
  const departments = productDepartments.map((department) => ({
    ...department,
    subcategories: [...department.subcategories],
  }));
  const departmentsBySlug = new Map(departments.map((department) => [department.slug, department]));
  const fallbackImage = productDepartments[0]?.image || '';

  requests.forEach((request) => {
    let department = departmentsBySlug.get(request.departmentSlug);
    if (!department) {
      department = {
        slug: request.departmentSlug,
        name: request.departmentName,
        description: `Explore products in ${request.departmentName}.`,
        image: fallbackImage,
        subcategories: [],
      };
      departments.push(department);
      departmentsBySlug.set(department.slug, department);
    }
    if (!department.subcategories.some(({ slug }) => slug === request.subcategorySlug)) {
      department.subcategories.push({
        slug: request.subcategorySlug,
        name: request.subcategoryName,
        image: fallbackImage,
      });
    }
  });

  return departments;
};
