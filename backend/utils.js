const fs = require('fs');

const calculator = ({a, b, operator}) => {
	switch (operator) {
		case '+':
			return a + b;
		case '-':
			return a - b;
		case '*':
			return a * b;
		case '/':
			if (b === 0) {
				throw new RangeError('Cannot divide by zero.');
			}
			return a / b;
		case '%':
			if (b === 0) {
				throw new RangeError('Cannot divide by zero.');
			}
			return a % b;
		case '**':
			return a ** b;
		default:
			throw new Error(`Unsupported calculator operator: ${operator}`);
	}
};

const storePdfInfo = ({path}) =>{
	const text = fs.readFileSync(path, 'utf-8');
	const textArr = text.split("\n");
	

	// create embedding and store in db


}

module.exports = { calculator };