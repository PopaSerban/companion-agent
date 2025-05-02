const express = require('express');
const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());

// Register the generate-book-image route
const generateBookImageRoute = require('./routes/generateBookImageRoute');
const suggestCategoryRoute = require('./routes/suggestCategoryRoute');
const decideOnCategoriesRoute = require('./routes/decideOnCategoriesRoute');
app.use('/api', generateBookImageRoute);
app.use('/api', suggestCategoryRoute);
app.use('/agent', decideOnCategoriesRoute);

app.get('/', (req, res) => {
  res.send('Hello from Companion Agent!');
});

app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});
