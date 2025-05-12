const express = require('express');
const app = express();
const port = process.env.PORT || 3000;

app.use(express.json());

// Register routes
const generateBookImageRoute = require('./routes/generateBookImageRoute');
const generateBatchImagesRoute = require('./routes/generateBatchImagesRoute');
const generateWordSearchPuzzlesRoute = require('./routes/generateWordSearchPuzzlesRoute');
const generateAPlusContentRoute = require('./routes/generateAPlusContentRoute');
const decideOnCategoriesRoute = require('./routes/decideOnCategoriesRoute');
const getNicheDataRoute = require('./routes/getNicheDataRoute');
const suggestNicheAgentRoute = require('./routes/suggestNicheAgentRoute');
app.use('/api', generateBookImageRoute);
app.use('/api', generateBatchImagesRoute);
app.use('/api', generateWordSearchPuzzlesRoute);
app.use('/api', generateAPlusContentRoute);
app.use('/agent', decideOnCategoriesRoute);
app.use('/agent', getNicheDataRoute);
app.use('/agent', suggestNicheAgentRoute);

app.get('/', (req, res) => {
  res.send('Hello from Companion Agent!');
});

app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});
