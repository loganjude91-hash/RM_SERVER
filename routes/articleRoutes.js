import express from 'express';
import { authenticate } from '../middleware/auth.js';
import ArticleList from '../models/ArticleList.js';
import ArticleType from '../models/ArticleType.js';
import PlatformAgreement from '../models/PlatformAgreement.js';
import { applyAutoIdFilter } from '../utils/autoId.js';

const router = express.Router();
router.use(authenticate);

// GET /api/article/list - Get article list with filtering and pagination
router.get('/list', async (req, res) => {
  try {
    if (!ArticleList) {
      console.error('❌ ArticleList model not available');
      return res.status(500).json({
        message: 'ArticleList model not loaded',
        data: [],
        total: 0
      });
    }

    const { page, limit, ...filters } = req.query;
    const query = {};
    
    // Filter by ID
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    
    // Filter by title (partial match)
    if (filters.title) {
      query.title = new RegExp(filters.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    
    // Filter by announcement type
    if (filters.announcementType) {
      query.announcement_type = new RegExp(filters.announcementType.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    
    // Pagination
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    // Fetch articles
    const articles = await ArticleList.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ to_sort: 1, id: -1 })
      .lean();
    
    const total = await ArticleList.countDocuments(query);
    
    res.json({
      data: articles.map(article => ({
        id: article.id,
        title: article.title,
        toSort: article.to_sort,
        content: article.content,
        addTime: article.add_time,
        changeTime: article.change_time,
        announcementType: article.announcement_type
      })),
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    console.error('❌ Error fetching article list:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({
      message: error.message || 'Failed to fetch article list',
      data: [],
      total: 0
    });
  }
});

// POST /api/article/list - Create new article
router.post('/list', async (req, res) => {
  try {
    const { title, to_sort, content, announcement_type, add_time, change_time } = req.body;

    const articleData = {
      title: title || '',
      to_sort: to_sort || 0,
      content: content || '',
      announcement_type: announcement_type || 'Help Center'
    };

    if (add_time) {
      articleData.add_time = new Date(add_time);
    }
    
    if (change_time) {
      articleData.change_time = new Date(change_time);
    }

    const article = new ArticleList(articleData);
    await article.save();

    res.status(201).json({
      message: 'Article created successfully',
      data: {
        id: article.id,
        title: article.title,
        toSort: article.to_sort,
        content: article.content,
        addTime: article.add_time,
        changeTime: article.change_time,
        announcementType: article.announcement_type
      }
    });
  } catch (error) {
    console.error('❌ Error creating article:', error);
    res.status(500).json({
      message: error.message || 'Failed to create article'
    });
  }
});

// PUT /api/article/list/:id - Update article
router.put('/list/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { title, to_sort, content, announcement_type, change_time } = req.body;

    const updateData = {};
    
    if (title !== undefined) updateData.title = title;
    if (to_sort !== undefined) updateData.to_sort = to_sort;
    if (content !== undefined) updateData.content = content;
    if (announcement_type !== undefined) updateData.announcement_type = announcement_type;
    if (change_time !== undefined) updateData.change_time = new Date(change_time);

    const article = await ArticleList.findOneAndUpdate(
      { id: parseInt(id, 10) },
      { $set: updateData },
      { new: true, runValidators: true }
    );

    if (!article) {
      return res.status(404).json({
        message: 'Article not found'
      });
    }

    res.json({
      message: 'Article updated successfully',
      data: {
        id: article.id,
        title: article.title,
        toSort: article.to_sort,
        content: article.content,
        addTime: article.add_time,
        changeTime: article.change_time,
        announcementType: article.announcement_type
      }
    });
  } catch (error) {
    console.error('❌ Error updating article:', error);
    res.status(500).json({
      message: error.message || 'Failed to update article'
    });
  }
});

// DELETE /api/article/list/:id - Delete article
router.delete('/list/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const article = await ArticleList.findOneAndDelete({
      id: parseInt(id, 10)
    });

    if (!article) {
      return res.status(404).json({
        message: 'Article not found'
      });
    }

    res.json({
      message: 'Article deleted successfully'
    });
  } catch (error) {
    console.error('❌ Error deleting article:', error);
    res.status(500).json({
      message: error.message || 'Failed to delete article'
    });
  }
});

// GET /api/articles/type - Get article types with filtering and pagination
router.get('/type', async (req, res) => {
  try {
    if (!ArticleType) {
      console.error('❌ ArticleType model not available');
      return res.status(500).json({
        message: 'ArticleType model not loaded',
        data: [],
        total: 0
      });
    }

    const { page, limit, ...filters } = req.query;
    const query = {};
    
    // Filter by ID
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    
    // Filter by name (partial match)
    if (filters.name) {
      query.name = new RegExp(filters.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    
    // Filter by status
    if (filters.status && filters.status !== 'all') {
      query.status = filters.status;
    }
    
    // Pagination
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    // Fetch article types
    const articleTypes = await ArticleType.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ id: -1 })
      .lean();
    
    const total = await ArticleType.countDocuments(query);
    
    res.json({
      data: articleTypes.map(type => ({
        id: type.id,
        name: type.name,
        slug: type.slug,
        articleCount: type.article_count,
        status: type.status,
        createdAt: type.created_at,
        updatedAt: type.updated_at
      })),
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    console.error('❌ Error fetching article types:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({
      message: error.message || 'Failed to fetch article types',
      data: [],
      total: 0
    });
  }
});

// POST /api/articles/type - Create new article type
router.post('/type', async (req, res) => {
  try {
    const { name, slug, article_count, status } = req.body;

    const articleTypeData = {
      name: name || '',
      slug: slug || '',
      article_count: article_count || 0,
      status: status || 'visible'
    };

    const articleType = new ArticleType(articleTypeData);
    await articleType.save();

    res.status(201).json({
      message: 'Article type created successfully',
      data: {
        id: articleType.id,
        name: articleType.name,
        slug: articleType.slug,
        articleCount: articleType.article_count,
        status: articleType.status,
        createdAt: articleType.created_at,
        updatedAt: articleType.updated_at
      }
    });
  } catch (error) {
    console.error('❌ Error creating article type:', error);
    res.status(500).json({
      message: error.message || 'Failed to create article type'
    });
  }
});

// PUT /api/articles/type/:id - Update article type
router.put('/type/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, slug, article_count, status } = req.body;

    const updateData = {};
    
    if (name !== undefined) updateData.name = name;
    if (slug !== undefined) updateData.slug = slug;
    if (article_count !== undefined) updateData.article_count = article_count;
    if (status !== undefined) updateData.status = status;

    const articleType = await ArticleType.findOneAndUpdate(
      { id: parseInt(id, 10) },
      { $set: updateData },
      { new: true, runValidators: true }
    );

    if (!articleType) {
      return res.status(404).json({
        message: 'Article type not found'
      });
    }

    res.json({
      message: 'Article type updated successfully',
      data: {
        id: articleType.id,
        name: articleType.name,
        slug: articleType.slug,
        articleCount: articleType.article_count,
        status: articleType.status,
        createdAt: articleType.created_at,
        updatedAt: articleType.updated_at
      }
    });
  } catch (error) {
    console.error('❌ Error updating article type:', error);
    res.status(500).json({
      message: error.message || 'Failed to update article type'
    });
  }
});

// DELETE /api/articles/type/:id - Delete article type
router.delete('/type/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const articleType = await ArticleType.findOneAndDelete({
      id: parseInt(id, 10)
    });

    if (!articleType) {
      return res.status(404).json({
        message: 'Article type not found'
      });
    }

    res.json({
      message: 'Article type deleted successfully'
    });
  } catch (error) {
    console.error('❌ Error deleting article type:', error);
    res.status(500).json({
      message: error.message || 'Failed to delete article type'
    });
  }
});

// GET /api/articles/platform-agreement - Get platform agreements with filtering and pagination
router.get('/platform-agreement', async (req, res) => {
  try {
    if (!PlatformAgreement) {
      console.error('❌ PlatformAgreement model not available');
      return res.status(500).json({
        message: 'PlatformAgreement model not loaded',
        data: [],
        total: 0
      });
    }

    const { page, limit, ...filters } = req.query;
    const query = {};
    
    // Filter by ID
    if (filters.id) {
      applyAutoIdFilter(query, 'id', filters.id);
    }
    
    // Filter by title (partial match)
    if (filters.title) {
      query.title = new RegExp(filters.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    }
    
    // Pagination
    const numericLimit = parseInt(limit, 10) || 10;
    const numericPage = parseInt(page, 10) || 1;
    
    // Fetch platform agreements
    const agreements = await PlatformAgreement.find(query)
      .limit(numericLimit)
      .skip((numericPage - 1) * numericLimit)
      .sort({ id: -1 })
      .lean();
    
    const total = await PlatformAgreement.countDocuments(query);
    
    res.json({
      data: agreements.map(agreement => ({
        id: agreement.id,
        title: agreement.title,
        content: agreement.content,
        changeTime: agreement.change_time,
        createdAt: agreement.created_at,
        updatedAt: agreement.updated_at
      })),
      totalPages: Math.ceil(total / numericLimit),
      currentPage: numericPage,
      total
    });
  } catch (error) {
    console.error('❌ Error fetching platform agreements:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({
      message: error.message || 'Failed to fetch platform agreements',
      data: [],
      total: 0
    });
  }
});

// POST /api/articles/platform-agreement - Create new platform agreement
router.post('/platform-agreement', async (req, res) => {
  try {
    const { title, content } = req.body;

    const agreementData = {
      title: title || '',
      content: {
        english: content?.english || '',
        hindi: content?.hindi || '',
        bengali: content?.bengali || ''
      }
    };

    const agreement = new PlatformAgreement(agreementData);
    await agreement.save();

    res.status(201).json({
      message: 'Platform agreement created successfully',
      data: {
        id: agreement.id,
        title: agreement.title,
        content: agreement.content,
        changeTime: agreement.change_time,
        createdAt: agreement.created_at,
        updatedAt: agreement.updated_at
      }
    });
  } catch (error) {
    console.error('❌ Error creating platform agreement:', error);
    res.status(500).json({
      message: error.message || 'Failed to create platform agreement'
    });
  }
});

// PUT /api/articles/platform-agreement/:id - Update platform agreement
router.put('/platform-agreement/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { title, content } = req.body;

    const updateData = {};
    
    if (title !== undefined) updateData.title = title;
    if (content !== undefined) {
      updateData.content = {
        english: content.english || '',
        hindi: content.hindi || '',
        bengali: content.bengali || ''
      };
    }

    const agreement = await PlatformAgreement.findOneAndUpdate(
      { id: parseInt(id, 10) },
      { $set: updateData },
      { new: true, runValidators: true }
    );

    if (!agreement) {
      return res.status(404).json({
        message: 'Platform agreement not found'
      });
    }

    res.json({
      message: 'Platform agreement updated successfully',
      data: {
        id: agreement.id,
        title: agreement.title,
        content: agreement.content,
        changeTime: agreement.change_time,
        createdAt: agreement.created_at,
        updatedAt: agreement.updated_at
      }
    });
  } catch (error) {
    console.error('❌ Error updating platform agreement:', error);
    res.status(500).json({
      message: error.message || 'Failed to update platform agreement'
    });
  }
});

// DELETE /api/articles/platform-agreement/:id - Delete platform agreement
router.delete('/platform-agreement/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const agreement = await PlatformAgreement.findOneAndDelete({
      id: parseInt(id, 10)
    });

    if (!agreement) {
      return res.status(404).json({
        message: 'Platform agreement not found'
      });
    }

    res.json({
      message: 'Platform agreement deleted successfully'
    });
  } catch (error) {
    console.error('❌ Error deleting platform agreement:', error);
    res.status(500).json({
      message: error.message || 'Failed to delete platform agreement'
    });
  }
});

export default router;
