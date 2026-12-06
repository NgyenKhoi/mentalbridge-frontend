/* global jest */
// Lottie is a native view and is not available in Jest: this stub renders a plain view and records the play call.
const React = require('react')
const { View } = require('react-native')

const LottieView = React.forwardRef(function LottieView(props, ref) {
  React.useImperativeHandle(ref, () => ({
    play: jest.fn(),
    reset: jest.fn(),
    pause: jest.fn(),
  }))
  return React.createElement(View, { testID: props.testID, style: props.style })
})

module.exports = LottieView
module.exports.default = LottieView
